"""The health endpoint, including what it does when a dependency is down."""
from unittest.mock import patch


def test_health_reports_ok_when_both_dependencies_answer(client):
    """Redis is stubbed so the suite needs only postgres to run. The database
    half of this is real — `client` is wired to the test database."""
    with patch("api.api.routes.health.redis_client") as redis:
        redis.ping.return_value = True
        response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "checks": {"database": "ok", "redis": "ok"},
    }


def test_health_returns_503_when_redis_is_down(client):
    with patch("api.api.routes.health.redis_client") as redis:
        redis.ping.side_effect = ConnectionError("connection refused")
        response = client.get("/health")

    assert response.status_code == 503
    assert response.json()["status"] == "degraded"
    assert response.json()["checks"] == {"database": "ok", "redis": "down"}


def test_health_returns_503_when_the_database_is_down(client):
    from api.app import app
    from api.core.database import get_db

    class BrokenSession:
        def execute(self, *args, **kwargs):
            raise ConnectionError("could not connect to server")

    app.dependency_overrides[get_db] = lambda: BrokenSession()
    try:
        response = client.get("/health")
    finally:
        app.dependency_overrides.pop(get_db)

    assert response.status_code == 503
    assert response.json()["checks"]["database"] == "down"
