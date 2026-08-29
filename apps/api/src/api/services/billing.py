"""Turning Paystack events into plan changes.

The rules, in one place:

* A successful charge extends `plan_expires_at` from whichever is later, now or
  the existing expiry, so paying early never loses days.
* Every charge is recorded in `payments` under Paystack's reference, which is
  unique. A replayed webhook — Paystack retries until it gets a 200 — finds the
  row already there and changes nothing.
* Cancelling stops the renewal at Paystack and leaves `plan_expires_at` alone:
  the player keeps pro until the period they paid for runs out.
* Nothing downgrades an account on a schedule. `User.has_pro` compares the
  expiry to now on every request, so a lapsed subscription is simply not pro
  any more.
"""
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from api.core.logging import get_logger
from api.models.payment import Payment
from api.models.user import Plan, PlanInterval, User
from api.services import paystack

logger = get_logger(__name__)


# Deliberately a little longer than the calendar period. Paystack retries a
# failed renewal for a few days, and cutting someone off before it has finished
# trying reads as a bug to them.
PERIOD_DAYS = {"monthly": 31, "quarterly": 93}


def _utcnow() -> datetime:
  """Naive UTC, matching the DateTime columns, which carry no timezone."""
  return datetime.now(timezone.utc).replace(tzinfo=None)


def _parse_paystack_date(value: str | None) -> datetime | None:
  if not value:
    return None
  try:
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
  except ValueError:
    return None
  if parsed.tzinfo is not None:
    parsed = parsed.astimezone(timezone.utc).replace(tzinfo=None)
  return parsed


def new_reference(user: User) -> str:
  """A reference we generate ourselves, so the transaction is traceable to an
  account before Paystack has told us anything."""
  return f"chess_{str(user.id).replace('-', '')[:8]}_{uuid.uuid4().hex[:16]}"


def start_checkout(db: Session, user: User, interval: str) -> dict:
  """Hand back the Paystack checkout URL for this account and cycle."""
  if interval not in PERIOD_DAYS:
    raise paystack.PaystackError(f"Unknown billing interval: {interval}")

  reference = new_reference(user)
  data = paystack.initialize_transaction(
    email=user.email,
    interval=interval,
    reference=reference,
    metadata={
      "user_id": str(user.id),
      "username": user.username,
      "interval": interval,
    },
  )

  logger.info("Checkout started: user_id=%s interval=%s ref=%s", user.id, interval, reference)

  return {
    "authorization_url": data.get("authorization_url"),
    "reference": data.get("reference", reference),
  }


def _extend(user: User, interval: str, until: datetime | None = None) -> None:
  base = max(_utcnow(), user.plan_expires_at or _utcnow())
  user.plan = Plan.pro
  user.plan_interval = PlanInterval(interval)
  user.plan_expires_at = until or base + timedelta(days=PERIOD_DAYS[interval])
  # Resubscribing clears an earlier cancellation.
  user.plan_cancelled_at = None


def record_charge(
  db: Session,
  user: User,
  *,
  reference: str,
  amount: int,
  currency: str,
  interval: str,
  raw_event: dict | None = None,
  next_payment_date: datetime | None = None,
) -> bool:
  """Credit one successful payment. False means it was already credited.

  The unique index on `payments.reference` is the idempotency guard, and it is
  the database that enforces it — two webhook deliveries arriving at once both
  pass a "does this row exist" check, but only one of them can commit.
  """
  existing = db.query(Payment).filter(Payment.reference == reference).first()
  if existing:
    logger.info("Charge %s already applied, ignoring replay", reference)
    return False

  db.add(Payment(
    user_id=user.id,
    reference=reference,
    amount=amount,
    currency=currency,
    interval=interval,
    status="success",
    raw_event=raw_event,
  ))
  _extend(user, interval, until=next_payment_date)

  try:
    db.commit()
  except IntegrityError:
    # The other delivery won the race; it has already credited the account.
    db.rollback()
    logger.info("Charge %s raced with another delivery, ignoring", reference)
    return False

  db.refresh(user)
  logger.info(
    "Pro activated: user_id=%s interval=%s until=%s ref=%s",
    user.id, interval, user.plan_expires_at, reference,
  )
  return True


def verify_and_apply(db: Session, user: User, reference: str) -> dict:
  """Check a reference with Paystack and apply it if it paid.

  Called when the browser comes back from checkout. The webhook is the source
  of truth, but it can arrive after the player is already looking at the page,
  and neither path can credit the account twice.
  """
  data = paystack.verify_transaction(reference)

  if data.get("status") != "success":
    return {"status": data.get("status", "failed"), "applied": False}

  interval = (data.get("metadata") or {}).get("interval") or _interval_from_plan(data.get("plan_object"))
  if interval not in PERIOD_DAYS:
    logger.error("Verified charge %s has no usable interval", reference)
    raise paystack.PaystackError("This payment could not be matched to a plan.")

  applied = record_charge(
    db, user,
    reference=reference,
    amount=data.get("amount", 0),
    currency=data.get("currency", ""),
    interval=interval,
    raw_event=data,
  )

  _store_customer_codes(db, user, data)

  return {"status": "success", "applied": applied}


def _interval_from_plan(plan_object: dict | None) -> str | None:
  if not plan_object:
    return None
  interval = plan_object.get("interval")
  return interval if interval in PERIOD_DAYS else None


def _store_customer_codes(db: Session, user: User, data: dict) -> None:
  customer_code = (data.get("customer") or {}).get("customer_code")
  if customer_code and user.paystack_customer_code != customer_code:
    user.paystack_customer_code = customer_code
    db.commit()


def cancel(db: Session, user: User) -> None:
  """Stop the subscription renewing. Pro runs to the end of the paid period."""
  if user.paystack_subscription_code and user.paystack_email_token:
    paystack.disable_subscription(
      code=user.paystack_subscription_code,
      email_token=user.paystack_email_token,
    )
  else:
    # Paystack creates the subscription asynchronously, so a player who cancels
    # within seconds of paying may have no code yet. Marking it cancelled here
    # still stops the UI offering to cancel again; the next renewal attempt is
    # handled by the webhook.
    logger.warning("Cancel with no subscription code: user_id=%s", user.id)

  user.plan_cancelled_at = _utcnow()
  db.commit()
  db.refresh(user)
  logger.info("Subscription cancelled: user_id=%s until=%s", user.id, user.plan_expires_at)


# ---------------------------------------------------------------------------
# Webhooks
# ---------------------------------------------------------------------------

def _find_user(db: Session, data: dict) -> User | None:
  """Match an event to an account.

  Metadata first, because it is ours and exact. A renewal charge carries no
  metadata of ours, so the subscription and customer codes are next, and the
  email is the last resort.
  """
  metadata = data.get("metadata") or {}
  user_id = metadata.get("user_id") if isinstance(metadata, dict) else None
  if user_id:
    user = db.query(User).filter(User.id == user_id).first()
    if user:
      return user

  code = data.get("subscription_code")
  if code:
    user = db.query(User).filter(User.paystack_subscription_code == code).first()
    if user:
      return user

  customer_code = (data.get("customer") or {}).get("customer_code")
  if customer_code:
    user = db.query(User).filter(User.paystack_customer_code == customer_code).first()
    if user:
      return user

  email = (data.get("customer") or {}).get("email")
  if email:
    return db.query(User).filter(User.email == email.lower()).first()

  return None


def handle_event(db: Session, event: str, data: dict) -> str:
  """Apply one webhook. Returns a short description for the log.

  Unknown events are ignored on purpose: Paystack sends more than this app
  cares about, and a 200 stops it retrying something we will never act on.
  """
  user = _find_user(db, data)
  if not user:
    logger.warning("Webhook %s could not be matched to a user", event)
    return "unmatched"

  if event == "charge.success":
    interval = (
      (data.get("metadata") or {}).get("interval")
      if isinstance(data.get("metadata"), dict) else None
    ) or _interval_from_plan(data.get("plan_object") or data.get("plan")) or (
      user.plan_interval.value if user.plan_interval else None
    )
    if interval not in PERIOD_DAYS:
      logger.error("charge.success for user_id=%s with no usable interval", user.id)
      return "no-interval"

    _store_customer_codes(db, user, data)
    applied = record_charge(
      db, user,
      reference=data.get("reference", ""),
      amount=data.get("amount", 0),
      currency=data.get("currency", ""),
      interval=interval,
      raw_event=data,
    )
    return "applied" if applied else "duplicate"

  if event == "subscription.create":
    # The only place Paystack hands over the email token, which is required to
    # cancel later. Losing it means the player cannot cancel from this app.
    user.paystack_subscription_code = data.get("subscription_code")
    user.paystack_email_token = data.get("email_token")
    customer_code = (data.get("customer") or {}).get("customer_code")
    if customer_code:
      user.paystack_customer_code = customer_code

    next_payment = _parse_paystack_date(data.get("next_payment_date"))
    if next_payment and (user.plan_expires_at is None or next_payment > user.plan_expires_at):
      # Paystack's own schedule beats our day count.
      user.plan_expires_at = next_payment

    db.commit()
    return "subscription-linked"

  if event in ("subscription.disable", "subscription.not_renew"):
    user.plan_cancelled_at = _utcnow()
    db.commit()
    return "cancelled"

  if event == "invoice.payment_failed":
    # Nothing to do: Paystack retries, and if it never succeeds the account
    # lapses when plan_expires_at passes.
    logger.warning("Renewal payment failed: user_id=%s", user.id)
    return "payment-failed"

  return "ignored"


def subscription_state(user: User) -> dict:
  """What the client shows on the pricing page and in the account menu."""
  return {
    "plan": "pro" if user.has_pro else "free",
    "purchased_plan": user.plan.value,
    "interval": user.plan_interval.value if user.plan_interval else None,
    "expires_at": user.plan_expires_at.isoformat() if user.plan_expires_at else None,
    "cancelled": user.plan_cancelled_at is not None,
    # Admins are pro without paying, so the UI must not offer them a cancel
    # button or an upgrade prompt.
    "is_admin": user.is_admin,
    "can_cancel": bool(user.paystack_subscription_code) and user.plan_cancelled_at is None,
  }
