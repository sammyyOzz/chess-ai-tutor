from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from api.core.database import get_db
from api.core.logging import get_logger
from api.core.redis import redis_client


logger = get_logger(__name__)

health_router = APIRouter(tags=["health"])


def _check(name: str, probe) -> str:
    """Runs one dependency probe, turning any failure into "down"."""
    try:
        probe()
        return "ok"
    except Exception as exc:
        logger.warning("Health check failed for %s: %s", name, exc)
        return "down"


@health_router.get("/health")
def health(response: Response, db: Session = Depends(get_db)):
    """Liveness for the api and its two backing services.

    Returns 503 when either is unreachable so a deploy or an uptime check can
    tell a running process from a working one.
    """
    checks = {
        "database": _check("database", lambda: db.execute(text("SELECT 1"))),
        "redis": _check("redis", redis_client.ping),
    }

    healthy = all(state == "ok" for state in checks.values())
    if not healthy:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE

    return {"status": "ok" if healthy else "degraded", "checks": checks}
