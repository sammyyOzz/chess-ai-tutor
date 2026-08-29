import time

from fastapi import Depends, HTTPException, status
from redis import RedisError

from api.api.dependencies import get_current_user
from api.core.logging import get_logger
from api.core.redis import redis_client
from api.models.user import User
from api.services import entitlements

logger = get_logger(__name__)


class RateLimiter:
    """Per-user fixed-window rate limit, counted in Redis.

    Used as a drop-in replacement for `Depends(get_current_user)` on the
    endpoints that cost real money (OpenAI, Whisper) or real CPU (Stockfish),
    so one account cannot run up an unbounded bill.
    """

    def __init__(self, limit: int, window_seconds: int, name: str):
        self.limit = limit
        self.window_seconds = window_seconds
        self.name = name

    def __call__(self, current_user: User = Depends(get_current_user)) -> User:
        window = int(time.time() // self.window_seconds)
        key = f"ratelimit:{self.name}:{current_user.id}:{window}"

        try:
            count = redis_client.incr(key)
            if count == 1:
                redis_client.expire(key, self.window_seconds)
        except RedisError as exc:
            # A Redis blip must not lock players out of their own game.
            logger.warning("Rate limit check skipped, Redis unavailable: %s", exc)
            return current_user

        if count > self.limit:
            logger.warning(
                "Rate limit hit: user_id=%s bucket=%s count=%s",
                current_user.id, self.name, count,
            )
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="You're going a bit fast — give it a moment and try again.",
                headers={"Retry-After": str(self.window_seconds)},
            )

        return current_user


# The tutor turns are the expensive ones: each is several GPT-4.1 calls, and the
# audio route adds a Whisper transcription on top.
agent_rate_limit = RateLimiter(limit=30, window_seconds=60, name="agent")

# Stockfish only, but one engine search per request at depth 15.
engine_rate_limit = RateLimiter(limit=120, window_seconds=60, name="engine")


class MonthlyQuota:
    """Spends a plan allowance, on top of the per-minute rate limit.

    The rate limit stops a burst; this stops a month's worth. Both apply to the
    same routes, so this depends on the rate limiter rather than replacing it.

    A request that needs two allowances — a voice turn is also a tutor message —
    takes them in order and gives back what it already took if a later one is
    exhausted, so a refused request never costs the player anything.
    """

    def __init__(self, *buckets: str):
        self.buckets = buckets

    def __call__(self, current_user: User = Depends(agent_rate_limit)) -> User:
        spent = []

        for bucket in self.buckets:
            if entitlements.consume(bucket, current_user):
                spent.append(bucket)
                continue

            for used_bucket in spent:
                entitlements.refund(used_bucket, current_user)

            limit = entitlements.limits_for(current_user)
            message = (
                f"You've used all {limit.voice_turns_per_month} voice turns on the free plan this month."
                if bucket == entitlements.VOICE
                else f"You've used all {limit.tutor_messages_per_month} tutor messages on the free plan this month."
            )
            logger.info("Quota exhausted: user_id=%s bucket=%s", current_user.id, bucket)
            raise HTTPException(
                status_code=status.HTTP_402_PAYMENT_REQUIRED,
                detail={
                    "code": "quota_exhausted",
                    "bucket": bucket,
                    "message": f"{message} Upgrade to Pro for unlimited access.",
                },
            )

        return current_user


# Typing to the tutor spends a message; talking to it spends a voice turn and a
# message, since the same agents run either way.
tutor_quota = MonthlyQuota(entitlements.TUTOR)
voice_quota = MonthlyQuota(entitlements.VOICE, entitlements.TUTOR)
