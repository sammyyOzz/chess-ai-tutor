import time

from fastapi import Depends, HTTPException, status
from redis import RedisError

from api.api.dependencies import get_current_user
from api.core.logging import get_logger
from api.core.redis import redis_client
from api.models.user import User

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
