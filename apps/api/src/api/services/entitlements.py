"""What each plan is allowed to do, and how much of it is left.

Everything about the free/pro split lives here: the limits themselves, the
monthly counters that enforce them, and the plan catalogue the pricing page
reads. Routes ask this module questions; they never hardcode a number.

Both plans use the same models and the same engine — the split is volume and
depth, not a different product. Admins are unlimited on every axis.
"""
from dataclasses import dataclass
from datetime import datetime, timezone

from redis import RedisError

from api.core.config import config
from api.core.logging import get_logger
from api.core.redis import redis_client
from api.models.user import User

logger = get_logger(__name__)


# Counters live for a bit over two months so last month's bucket is still
# readable for support questions, but nothing accumulates forever.
_QUOTA_TTL_SECONDS = 70 * 24 * 60 * 60


@dataclass(frozen=True)
class Limits:
  """`None` anywhere means unlimited."""
  tutor_messages_per_month: int | None
  voice_turns_per_month: int | None
  saved_games: int | None
  # Stockfish search depth used when classifying moves. Deeper is slower and
  # more accurate; see DIFFICULTY_LEVELS in api.services.chess for the ladder.
  analysis_depth: int


FREE = Limits(
  tutor_messages_per_month=50,
  voice_turns_per_month=5,
  saved_games=10,
  analysis_depth=12,
)

PRO = Limits(
  tutor_messages_per_month=None,
  voice_turns_per_month=None,
  saved_games=None,
  analysis_depth=16,
)


def limits_for(user: User) -> Limits:
  return PRO if user.has_pro else FREE


# ---------------------------------------------------------------------------
# The plan catalogue
#
# One description of the plans, used by the pricing page and the checkout
# route, so a price can never be advertised in one place and charged in
# another. Amounts are in the currency's smallest unit.
# ---------------------------------------------------------------------------

def plan_catalogue() -> list[dict]:
  return [
    {
      "id": "free",
      "name": "Free",
      "tagline": "The whole game, with the tutor on a leash.",
      "amount": 0,
      "currency": config.PAYSTACK_CURRENCY,
      "interval": None,
      "features": [
        "Unlimited games against Stockfish",
        "All six strengths, Novice to Grandmaster",
        "Legal-move hints, click-to-move, take-backs",
        f"{FREE.tutor_messages_per_month} tutor messages a month",
        f"{FREE.voice_turns_per_month} voice turns a month",
        "Move-by-move blunder detection",
        f"Up to {FREE.saved_games} saved games",
      ],
    },
    {
      "id": "pro-monthly",
      "name": "Pro",
      "tagline": "Ask as much as you like.",
      "amount": config.PRO_MONTHLY_AMOUNT,
      "currency": config.PAYSTACK_CURRENCY,
      "interval": "monthly",
      "features": [
        "Everything in Free",
        "Unlimited tutor messages",
        "Unlimited hands-free voice play",
        "Deeper engine analysis on every move",
        "Unlimited saved games",
      ],
    },
    {
      "id": "pro-quarterly",
      "name": "Pro",
      "tagline": "Three months, one payment.",
      "amount": config.PRO_QUARTERLY_AMOUNT,
      "currency": config.PAYSTACK_CURRENCY,
      "interval": "quarterly",
      "features": [
        "Everything in Pro monthly",
        "Billed every three months",
      ],
    },
  ]


# ---------------------------------------------------------------------------
# Monthly counters
# ---------------------------------------------------------------------------

TUTOR = "tutor"
VOICE = "voice"


def _period() -> str:
  """The bucket a usage counter falls in. Calendar month, UTC."""
  return datetime.now(timezone.utc).strftime("%Y-%m")


def _key(bucket: str, user: User) -> str:
  return f"quota:{bucket}:{user.id}:{_period()}"


def _limit(bucket: str, user: User) -> int | None:
  limits = limits_for(user)
  return {
    TUTOR: limits.tutor_messages_per_month,
    VOICE: limits.voice_turns_per_month,
  }[bucket]


def used(bucket: str, user: User) -> int:
  """How much of this month's allowance is already spent."""
  try:
    return int(redis_client.get(_key(bucket, user)) or 0)
  except RedisError as exc:
    logger.warning("Quota read skipped, Redis unavailable: %s", exc)
    return 0


def remaining(bucket: str, user: User) -> int | None:
  """`None` for an unlimited plan."""
  limit = _limit(bucket, user)
  if limit is None:
    return None
  return max(0, limit - used(bucket, user))


def consume(bucket: str, user: User) -> bool:
  """Spend one unit. False means the allowance is gone.

  Increments first and compares afterwards, so two requests racing cannot both
  see the last unit as free.
  """
  limit = _limit(bucket, user)
  if limit is None:
    return True

  key = _key(bucket, user)
  try:
    count = redis_client.incr(key)
    if count == 1:
      redis_client.expire(key, _QUOTA_TTL_SECONDS)
  except RedisError as exc:
    # A Redis outage must not read as "your allowance is gone" to someone who
    # has paid. The rate limiter fails open for the same reason.
    logger.warning("Quota check skipped, Redis unavailable: %s", exc)
    return True

  return count <= limit


def refund(bucket: str, user: User) -> None:
  """Give a consumed unit back, for a request that never reached the model."""
  if _limit(bucket, user) is None:
    return
  try:
    redis_client.decr(_key(bucket, user))
  except RedisError as exc:
    logger.warning("Quota refund skipped, Redis unavailable: %s", exc)


def usage_summary(user: User) -> dict:
  """Everything the client needs to render "12 messages left"."""
  limits = limits_for(user)
  return {
    "tutor_messages": {
      "used": used(TUTOR, user),
      "limit": limits.tutor_messages_per_month,
      "remaining": remaining(TUTOR, user),
    },
    "voice_turns": {
      "used": used(VOICE, user),
      "limit": limits.voice_turns_per_month,
      "remaining": remaining(VOICE, user),
    },
    "saved_games": {"limit": limits.saved_games},
    "analysis_depth": limits.analysis_depth,
    "period": _period(),
  }
