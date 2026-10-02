import json

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy.orm import Session
from typing import Literal

from api.api.dependencies import get_current_user
from api.core.database import get_db
from api.core.logging import get_logger
from api.models.user import User
from api.core.config import config
from api.services import billing, entitlements, paystack

logger = get_logger(__name__)

billing_router = APIRouter(prefix="/billing", tags=["billing"])


class CheckoutRequest(BaseModel):
  interval: Literal["monthly", "quarterly"]


class VerifyRequest(BaseModel):
  reference: str


@billing_router.get("/plans")
def plans():
  """The plan catalogue, for the pricing page. Public: the prices are public."""
  return {
    "plans": entitlements.plan_catalogue(),
    "currency": config.PAYSTACK_CURRENCY,
    # A deploy with no Paystack key still shows prices; it just cannot sell.
    "billing_enabled": paystack.is_configured(),
  }


@billing_router.get("/subscription")
def subscription(current_user: User = Depends(get_current_user)):
  """This account's plan and what is left of this month's allowances."""
  return {
    **billing.subscription_state(current_user),
    "usage": entitlements.usage_summary(current_user),
  }


@billing_router.post("/checkout")
def checkout(
  body: CheckoutRequest,
  db: Session = Depends(get_db),
  current_user: User = Depends(get_current_user),
):
  """Start a Paystack checkout and hand back the URL to send the browser to."""
  if not paystack.is_configured():
    raise HTTPException(
      status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
      detail="Billing is not available right now.",
    )

  if current_user.is_admin:
    raise HTTPException(status_code=400, detail="Admin accounts already have every feature.")

  if current_user.has_pro and not current_user.plan_cancelled_at:
    raise HTTPException(status_code=400, detail="You're already on Pro.")

  try:
    return billing.start_checkout(db, current_user, body.interval)
  except paystack.PaystackError as exc:
    raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc))


@billing_router.post("/verify")
def verify(
  body: VerifyRequest,
  db: Session = Depends(get_db),
  current_user: User = Depends(get_current_user),
):
  """Confirm a checkout the moment the browser comes back.

  The webhook is the authority, but it can land after the player is already
  staring at the callback page. Both paths go through the same idempotent
  `record_charge`, so whichever arrives first wins and the other is a no-op.
  """
  try:
    result = billing.verify_and_apply(db, current_user, body.reference)
  except paystack.PaystackError as exc:
    raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc))

  return {
    **result,
    "subscription": {
      **billing.subscription_state(current_user),
      "usage": entitlements.usage_summary(current_user),
    },
  }


@billing_router.post("/cancel")
def cancel(
  db: Session = Depends(get_db),
  current_user: User = Depends(get_current_user),
):
  """Stop the renewal. Pro stays on until the paid period ends."""
  if current_user.is_admin:
    raise HTTPException(status_code=400, detail="Admin accounts have no subscription to cancel.")
  if not current_user.has_pro:
    raise HTTPException(status_code=400, detail="You're not on a paid plan.")

  try:
    billing.cancel(db, current_user)
  except paystack.PaystackError as exc:
    raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc))

  return billing.subscription_state(current_user)


@billing_router.post("/webhook", include_in_schema=False)
async def webhook(request: Request, db: Session = Depends(get_db)):
  """Paystack's callback.

  The signature is over the exact bytes Paystack sent, so the body is read raw
  and parsed afterwards — re-serialising it would change the bytes and every
  event would fail verification.

  Anything that is not a forgery gets a 200, including events this app ignores.
  A non-200 makes Paystack retry for hours.
  """
  raw = await request.body()

  if not paystack.signature_is_valid(raw, request.headers.get("x-paystack-signature")):
    logger.warning("Rejected a webhook with a bad signature")
    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid signature")

  try:
    payload = json.loads(raw)
  except ValueError:
    logger.error("Webhook body was not JSON")
    return {"status": "ignored"}

  event = payload.get("event", "")
  data = payload.get("data") or {}

  try:
    outcome = billing.handle_event(db, event, data)
  except Exception:
    # A crash here means Paystack retries, which is right for a transient
    # fault and harmless for a permanent one — record_charge is idempotent.
    logger.exception("Webhook %s failed", event)
    raise

  logger.info("Webhook %s: %s", event, outcome)
  return {"status": outcome}
