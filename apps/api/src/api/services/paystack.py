"""Thin client over the Paystack REST API.

Only the five calls this app makes. Everything returns Paystack's `data`
object, or raises PaystackError with a message fit to show a player.
"""
import hashlib
import hmac

import httpx

from api.core.config import config
from api.core.logging import get_logger

logger = get_logger(__name__)

TIMEOUT = httpx.Timeout(20.0)

# Paystack's own names for the billing cycles we sell.
INTERVALS = {"monthly": "monthly", "quarterly": "quarterly"}


class PaystackError(Exception):
  """A call to Paystack failed, or came back with status: false."""


def is_configured() -> bool:
  return bool(config.PAYSTACK_SECRET_KEY)


def plan_code_for(interval: str) -> str:
  code = {
    "monthly": config.PAYSTACK_PLAN_CODE_MONTHLY,
    "quarterly": config.PAYSTACK_PLAN_CODE_QUARTERLY,
  }.get(interval, "")
  if not code:
    raise PaystackError(
      f"No Paystack plan code configured for the {interval} plan. "
      "Run `make paystack-plans` and put the codes in .env."
    )
  return code


def amount_for(interval: str) -> int:
  return {
    "monthly": config.PRO_MONTHLY_AMOUNT,
    "quarterly": config.PRO_QUARTERLY_AMOUNT,
  }[interval]


def _request(method: str, path: str, **kwargs) -> dict:
  if not is_configured():
    raise PaystackError("Billing is not configured on this server.")

  headers = {
    "Authorization": f"Bearer {config.PAYSTACK_SECRET_KEY}",
    "Content-Type": "application/json",
  }

  try:
    with httpx.Client(base_url=config.PAYSTACK_BASE_URL, timeout=TIMEOUT) as client:
      response = client.request(method, path, headers=headers, **kwargs)
  except httpx.HTTPError as exc:
    logger.error("Paystack %s %s failed: %s", method, path, exc)
    raise PaystackError("Could not reach Paystack. Please try again.") from exc

  try:
    body = response.json()
  except ValueError:
    logger.error("Paystack %s %s returned non-JSON (%s)", method, path, response.status_code)
    raise PaystackError("Paystack returned an unexpected response.")

  if not response.is_success or not body.get("status"):
    message = body.get("message") or "Paystack rejected the request."
    logger.error("Paystack %s %s: %s (%s)", method, path, message, response.status_code)
    raise PaystackError(message)

  return body.get("data") or {}


def initialize_transaction(*, email: str, interval: str, reference: str, metadata: dict) -> dict:
  """Start a subscription checkout.

  Passing `plan` is what makes this recurring: Paystack takes the amount and
  the cycle from the plan and creates a subscription once the first charge
  succeeds, so no amount is sent here.
  """
  return _request(
    "POST",
    "/transaction/initialize",
    json={
      "email": email,
      "plan": plan_code_for(interval),
      "reference": reference,
      "callback_url": config.BILLING_CALLBACK_URL,
      "metadata": metadata,
    },
  )


def verify_transaction(reference: str) -> dict:
  return _request("GET", f"/transaction/verify/{reference}")


def fetch_subscription(code: str) -> dict:
  return _request("GET", f"/subscription/{code}")


def disable_subscription(*, code: str, email_token: str) -> dict:
  """Stop a subscription renewing. Access runs to the end of the paid period."""
  return _request("POST", "/subscription/disable", json={"code": code, "token": email_token})


def create_plan(*, name: str, amount: int, interval: str, currency: str) -> dict:
  """Used by scripts/create_paystack_plans.py, not on any request path."""
  return _request(
    "POST",
    "/plan",
    json={"name": name, "amount": amount, "interval": interval, "currency": currency},
  )


def signature_is_valid(raw_body: bytes, signature: str | None) -> bool:
  """Whether a webhook really came from Paystack.

  Paystack signs the raw request body with the secret key using HMAC-SHA512.
  Without this check anyone who knows the URL could grant themselves pro.
  """
  if not signature or not is_configured():
    return False

  expected = hmac.new(
    config.PAYSTACK_SECRET_KEY.encode(),
    raw_body,
    hashlib.sha512,
  ).hexdigest()

  return hmac.compare_digest(expected, signature)
