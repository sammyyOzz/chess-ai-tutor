"""Plans, quotas and the Paystack flow.

Nothing here talks to Paystack: the client module is stubbed, so these tests
cover the parts that decide what an account may do, which is where a mistake
either loses money or locks out someone who paid.
"""
import hashlib
import hmac
import json
from datetime import datetime, timedelta, timezone

import pytest

from api.core.config import config
from api.models.payment import Payment
from api.models.user import Plan, PlanInterval, User, UserRole
from api.services import billing, entitlements
from api.utils.auth import create_access_token, hash_password


def _naive_utc(**delta):
    return datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(**delta)


def make_user(db, **overrides):
    user = User(
        email=overrides.pop("email", "player@example.com"),
        username=overrides.pop("username", "player"),
        hashed_password=hash_password("test-password"),
        **overrides,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def auth(user):
    return {"Authorization": f"Bearer {create_access_token({'sub': user.email})}"}


@pytest.fixture(autouse=True)
def clear_quota_counters():
    """Counters live in Redis, which the database truncation does not touch."""
    from api.core.redis import redis_client
    yield
    for key in redis_client.scan_iter("quota:*"):
        redis_client.delete(key)
    for key in redis_client.scan_iter("ratelimit:*"):
        redis_client.delete(key)


# ---------------------------------------------------------------------------
# Who is entitled to what
# ---------------------------------------------------------------------------

def test_a_new_account_is_on_the_free_plan(db):
    user = make_user(db)

    assert user.plan == Plan.free
    assert user.has_pro is False
    assert entitlements.limits_for(user) is entitlements.FREE


def test_a_paid_account_has_pro_until_its_period_ends(db):
    user = make_user(db, plan=Plan.pro, plan_expires_at=_naive_utc(days=5))

    assert user.has_pro is True
    assert entitlements.limits_for(user) is entitlements.PRO


def test_pro_lapses_on_its_own_once_the_period_has_passed(db):
    """No scheduled job downgrades anyone; the expiry is checked per request."""
    user = make_user(db, plan=Plan.pro, plan_expires_at=_naive_utc(days=-1))

    assert user.has_pro is False
    assert entitlements.limits_for(user) is entitlements.FREE


def test_a_cancelled_subscription_keeps_pro_until_the_period_ends(db):
    user = make_user(
        db,
        plan=Plan.pro,
        plan_expires_at=_naive_utc(days=10),
        plan_cancelled_at=_naive_utc(),
    )

    assert user.has_pro is True


def test_admins_have_pro_without_paying(db):
    user = make_user(db, role=UserRole.admin)

    assert user.plan == Plan.free
    assert user.has_pro is True
    assert entitlements.limits_for(user) is entitlements.PRO


# ---------------------------------------------------------------------------
# Monthly allowances
# ---------------------------------------------------------------------------

def test_free_allowance_runs_out_and_pro_does_not(db):
    free = make_user(db)
    pro = make_user(
        db, email="pro@example.com", username="pro",
        plan=Plan.pro, plan_expires_at=_naive_utc(days=5),
    )

    for _ in range(entitlements.FREE.tutor_messages_per_month):
        assert entitlements.consume(entitlements.TUTOR, free) is True
    assert entitlements.consume(entitlements.TUTOR, free) is False

    for _ in range(entitlements.FREE.tutor_messages_per_month + 1):
        assert entitlements.consume(entitlements.TUTOR, pro) is True


def test_remaining_counts_down_and_is_none_for_pro(db):
    free = make_user(db)
    entitlements.consume(entitlements.TUTOR, free)

    assert entitlements.remaining(entitlements.TUTOR, free) == (
        entitlements.FREE.tutor_messages_per_month - 1
    )

    pro = make_user(
        db, email="pro@example.com", username="pro",
        plan=Plan.pro, plan_expires_at=_naive_utc(days=5),
    )
    assert entitlements.remaining(entitlements.TUTOR, pro) is None


def test_a_refused_voice_turn_costs_no_tutor_message(db, client):
    """A voice turn spends two allowances; if the second is gone the first has
    to come back, or a free player loses messages to a request that never ran."""
    user = make_user(db)

    for _ in range(entitlements.FREE.tutor_messages_per_month):
        entitlements.consume(entitlements.TUTOR, user)
    before = entitlements.used(entitlements.VOICE, user)

    response = client.post(
        "/api/v1/agent/audio-chat",
        headers=auth(user),
        files={"audio": ("a.webm", b"not-audio", "audio/webm")},
        data={"game_id": "irrelevant", "game_state_fen": "startpos"},
    )

    assert response.status_code == 402
    assert entitlements.used(entitlements.VOICE, user) == before


def test_the_tutor_is_refused_once_the_month_is_spent(db, client):
    user = make_user(db)
    for _ in range(entitlements.FREE.tutor_messages_per_month):
        entitlements.consume(entitlements.TUTOR, user)

    response = client.post(
        "/api/v1/agent/text-chat",
        headers=auth(user),
        json={
            "game_id": "irrelevant",
            "query": "why was that bad?",
            "game_state_fen": "startpos",
        },
    )

    assert response.status_code == 402
    assert response.json()["detail"]["code"] == "quota_exhausted"


def test_free_accounts_are_capped_on_saved_games(db, client):
    user = make_user(db)

    for _ in range(entitlements.FREE.saved_games):
        assert client.post("/api/v1/games", headers=auth(user), json={}).status_code == 200

    response = client.post("/api/v1/games", headers=auth(user), json={})

    assert response.status_code == 402
    assert response.json()["detail"]["code"] == "saved_games_limit"


def test_pro_accounts_are_not_capped_on_saved_games(db, client):
    user = make_user(
        db, plan=Plan.pro, plan_expires_at=_naive_utc(days=5),
    )

    for _ in range(entitlements.FREE.saved_games + 2):
        assert client.post("/api/v1/games", headers=auth(user), json={}).status_code == 200


def test_pro_gets_a_deeper_analysis_than_free():
    assert entitlements.PRO.analysis_depth > entitlements.FREE.analysis_depth


# ---------------------------------------------------------------------------
# Crediting a payment
# ---------------------------------------------------------------------------

def test_a_successful_charge_turns_on_pro(db):
    user = make_user(db)

    applied = billing.record_charge(
        db, user, reference="ref-1", amount=700, currency="USD", interval="monthly",
    )

    assert applied is True
    assert user.has_pro is True
    assert user.plan_interval == PlanInterval.monthly
    assert user.plan_expires_at > _naive_utc(days=30)


def test_the_same_charge_is_never_credited_twice(db):
    """Paystack retries a webhook until it gets a 200."""
    user = make_user(db)
    billing.record_charge(
        db, user, reference="ref-1", amount=700, currency="USD", interval="monthly",
    )
    first_expiry = user.plan_expires_at

    applied = billing.record_charge(
        db, user, reference="ref-1", amount=700, currency="USD", interval="monthly",
    )

    assert applied is False
    assert user.plan_expires_at == first_expiry
    assert db.query(Payment).filter(Payment.reference == "ref-1").count() == 1


def test_renewing_extends_from_the_existing_expiry_not_from_today(db):
    """Paying early must not throw away the days already paid for."""
    user = make_user(db, plan=Plan.pro, plan_expires_at=_naive_utc(days=10))

    billing.record_charge(
        db, user, reference="ref-2", amount=700, currency="USD", interval="monthly",
    )

    assert user.plan_expires_at > _naive_utc(days=40)


def test_a_quarterly_charge_buys_three_months(db):
    user = make_user(db)

    billing.record_charge(
        db, user, reference="ref-3", amount=1900, currency="USD", interval="quarterly",
    )

    assert user.plan_interval == PlanInterval.quarterly
    assert user.plan_expires_at > _naive_utc(days=90)


def test_resubscribing_clears_an_earlier_cancellation(db):
    user = make_user(db, plan_cancelled_at=_naive_utc(days=-2))

    billing.record_charge(
        db, user, reference="ref-4", amount=700, currency="USD", interval="monthly",
    )

    assert user.plan_cancelled_at is None


# ---------------------------------------------------------------------------
# Webhooks
# ---------------------------------------------------------------------------

def _signed(payload: dict) -> tuple[bytes, str]:
    raw = json.dumps(payload).encode()
    signature = hmac.new(
        config.PAYSTACK_SECRET_KEY.encode(), raw, hashlib.sha512
    ).hexdigest()
    return raw, signature


@pytest.fixture
def paystack_key(monkeypatch):
    monkeypatch.setattr(config, "PAYSTACK_SECRET_KEY", "sk_test_pretend")
    return config.PAYSTACK_SECRET_KEY


def test_an_unsigned_webhook_is_rejected(client, paystack_key):
    """Without this check the webhook URL is a free upgrade for anyone."""
    response = client.post("/api/v1/billing/webhook", json={"event": "charge.success"})

    assert response.status_code == 401


def test_a_webhook_signed_with_the_wrong_key_is_rejected(client, paystack_key):
    raw, _ = _signed({"event": "charge.success", "data": {}})

    response = client.post(
        "/api/v1/billing/webhook",
        content=raw,
        headers={"x-paystack-signature": "deadbeef"},
    )

    assert response.status_code == 401


def test_a_signed_charge_webhook_activates_the_account(db, client, paystack_key):
    user = make_user(db)
    raw, signature = _signed({
        "event": "charge.success",
        "data": {
            "reference": "ref-hook-1",
            "amount": 700,
            "currency": "USD",
            "metadata": {"user_id": str(user.id), "interval": "monthly"},
            "customer": {"email": user.email, "customer_code": "CUS_x"},
        },
    })

    response = client.post(
        "/api/v1/billing/webhook",
        content=raw,
        headers={"x-paystack-signature": signature},
    )

    db.refresh(user)
    assert response.status_code == 200
    assert response.json()["status"] == "applied"
    assert user.has_pro is True
    assert user.paystack_customer_code == "CUS_x"


def test_a_replayed_charge_webhook_changes_nothing(db, client, paystack_key):
    user = make_user(db)
    raw, signature = _signed({
        "event": "charge.success",
        "data": {
            "reference": "ref-hook-2",
            "amount": 700,
            "currency": "USD",
            "metadata": {"user_id": str(user.id), "interval": "monthly"},
            "customer": {"email": user.email},
        },
    })
    headers = {"x-paystack-signature": signature}

    client.post("/api/v1/billing/webhook", content=raw, headers=headers)
    db.refresh(user)
    first_expiry = user.plan_expires_at

    second = client.post("/api/v1/billing/webhook", content=raw, headers=headers)

    db.refresh(user)
    assert second.json()["status"] == "duplicate"
    assert user.plan_expires_at == first_expiry


def test_subscription_create_stores_the_token_needed_to_cancel(db, client, paystack_key):
    next_payment = _naive_utc(days=60)
    user = make_user(db, plan=Plan.pro, plan_expires_at=_naive_utc(days=30))
    raw, signature = _signed({
        "event": "subscription.create",
        "data": {
            "subscription_code": "SUB_1",
            "email_token": "tok_1",
            "next_payment_date": f"{next_payment.isoformat()}Z",
            "customer": {"email": user.email, "customer_code": "CUS_y"},
        },
    })

    client.post(
        "/api/v1/billing/webhook", content=raw, headers={"x-paystack-signature": signature}
    )

    db.refresh(user)
    assert user.paystack_subscription_code == "SUB_1"
    assert user.paystack_email_token == "tok_1"
    assert user.plan_expires_at == next_payment


def test_a_disable_webhook_marks_the_account_cancelled_but_leaves_access(db, client, paystack_key):
    user = make_user(
        db, plan=Plan.pro, plan_expires_at=_naive_utc(days=20),
        paystack_subscription_code="SUB_2",
    )
    raw, signature = _signed({
        "event": "subscription.disable",
        "data": {"subscription_code": "SUB_2", "customer": {"email": user.email}},
    })

    client.post(
        "/api/v1/billing/webhook", content=raw, headers={"x-paystack-signature": signature}
    )

    db.refresh(user)
    assert user.plan_cancelled_at is not None
    assert user.has_pro is True


def test_an_unknown_event_is_accepted_and_ignored(db, client, paystack_key):
    user = make_user(db)
    raw, signature = _signed({
        "event": "customer.identification.failed",
        "data": {"customer": {"email": user.email}},
    })

    response = client.post(
        "/api/v1/billing/webhook", content=raw, headers={"x-paystack-signature": signature}
    )

    # A non-200 makes Paystack retry an event we will never act on.
    assert response.status_code == 200
    assert response.json()["status"] == "ignored"


# ---------------------------------------------------------------------------
# The billing routes
# ---------------------------------------------------------------------------

def test_the_plan_catalogue_is_public(client):
    response = client.get("/api/v1/billing/plans")

    assert response.status_code == 200
    plans = response.json()["plans"]
    assert [p["id"] for p in plans] == ["free", "pro-monthly", "pro-quarterly"]


def test_the_catalogue_prices_match_what_checkout_would_charge(client):
    plans = {p["id"]: p for p in client.get("/api/v1/billing/plans").json()["plans"]}

    assert plans["pro-monthly"]["amount"] == config.PRO_MONTHLY_AMOUNT
    assert plans["pro-quarterly"]["amount"] == config.PRO_QUARTERLY_AMOUNT


def test_the_subscription_endpoint_reports_the_plan_and_what_is_left(db, client):
    user = make_user(db)
    entitlements.consume(entitlements.TUTOR, user)

    body = client.get("/api/v1/billing/subscription", headers=auth(user)).json()

    assert body["plan"] == "free"
    assert body["usage"]["tutor_messages"]["remaining"] == (
        entitlements.FREE.tutor_messages_per_month - 1
    )


def test_checkout_is_unavailable_when_paystack_is_not_configured(db, client, monkeypatch):
    monkeypatch.setattr(config, "PAYSTACK_SECRET_KEY", "")
    user = make_user(db)

    response = client.post(
        "/api/v1/billing/checkout", headers=auth(user), json={"interval": "monthly"}
    )

    assert response.status_code == 503


def test_checkout_returns_the_paystack_url(db, client, monkeypatch, paystack_key):
    from api.services import paystack

    monkeypatch.setattr(
        paystack, "initialize_transaction",
        lambda **kwargs: {
            "authorization_url": "https://checkout.paystack.com/abc",
            "reference": kwargs["reference"],
        },
    )
    user = make_user(db)

    response = client.post(
        "/api/v1/billing/checkout", headers=auth(user), json={"interval": "quarterly"}
    )

    assert response.status_code == 200
    assert response.json()["authorization_url"] == "https://checkout.paystack.com/abc"


def test_checkout_rejects_an_interval_that_is_not_sold(db, client, paystack_key):
    user = make_user(db)

    response = client.post(
        "/api/v1/billing/checkout", headers=auth(user), json={"interval": "weekly"}
    )

    assert response.status_code == 422


def test_an_admin_is_not_offered_checkout(db, client, paystack_key):
    user = make_user(db, role=UserRole.admin)

    response = client.post(
        "/api/v1/billing/checkout", headers=auth(user), json={"interval": "monthly"}
    )

    assert response.status_code == 400


def test_cancelling_stops_the_renewal_and_keeps_access(db, client, monkeypatch, paystack_key):
    from api.services import paystack

    disabled = {}
    monkeypatch.setattr(
        paystack, "disable_subscription",
        lambda **kwargs: disabled.update(kwargs) or {},
    )
    user = make_user(
        db, plan=Plan.pro, plan_expires_at=_naive_utc(days=12),
        paystack_subscription_code="SUB_3", paystack_email_token="tok_3",
    )

    response = client.post("/api/v1/billing/cancel", headers=auth(user))

    db.refresh(user)
    assert response.status_code == 200
    assert disabled == {"code": "SUB_3", "email_token": "tok_3"}
    assert user.plan_cancelled_at is not None
    assert user.has_pro is True


def test_a_free_account_has_nothing_to_cancel(db, client, paystack_key):
    user = make_user(db)

    response = client.post("/api/v1/billing/cancel", headers=auth(user))

    assert response.status_code == 400


def test_the_admin_account_is_seeded_on_startup(db, client):
    """`client` starts the app, which runs the lifespan hook."""
    admin = db.query(User).filter(User.email == config.ADMIN_EMAIL.lower()).first()

    assert admin is not None
    assert admin.role == UserRole.admin
    assert admin.username == config.ADMIN_USERNAME
    assert admin.has_pro is True
