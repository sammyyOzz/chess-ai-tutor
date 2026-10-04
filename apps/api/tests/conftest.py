"""Test fixtures.

Everything here runs against a real Postgres rather than SQLite: the models use
Postgres UUID and JSON column types, so SQLite cannot build the schema. The
schema itself is built by running the migrations, which keeps them honest.
"""
import os
import pathlib
import tempfile

import pytest

REPO_ROOT = pathlib.Path(__file__).resolve().parents[3]


def _repo_env() -> dict:
    """The project's own .env, so a local run needs no extra configuration."""
    env_file = REPO_ROOT / ".env"
    if not env_file.exists():
        return {}
    values = {}
    for line in env_file.read_text().splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            values[key.strip()] = value.strip()
    return values


def _default_test_database_url() -> str:
    """The project's database URL, pointed at a separate test database.

    Never the development database: these tests truncate tables.
    """
    raw = os.environ.get("DATABASE_URL") or _repo_env().get("DATABASE_URL")
    if not raw:
        return "postgresql://chess:chess@localhost:5432/chess_test"
    # `postgres` is the compose service name, which only resolves inside the
    # compose network; from the host the published port is on localhost.
    base = raw.rpartition("/")[0].replace("@postgres:", "@localhost:")
    return f"{base}/chess_test"


# Must happen before anything under `api` is imported: the settings object and
# the SQLAlchemy engine are both module-level singletons built from these.
TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL") or _default_test_database_url()

os.environ["DATABASE_URL"] = TEST_DATABASE_URL
os.environ.setdefault("LOG_DIR", tempfile.mkdtemp(prefix="chess-test-logs-"))
os.environ.setdefault("JWT_SECRET", "test-secret-not-used-anywhere-real")
os.environ.setdefault("STOCKFISH_PATH", "/usr/games/stockfish")
os.environ.setdefault("GOOGLE_CLIENT_ID", "test-client-id.apps.googleusercontent.com")
for key in ("OPENAI_API_KEY", "GROQ_API_KEY", "GOOGLE_API_KEY"):
    os.environ.setdefault(key, "test-key")

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, text  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402

API_ROOT = pathlib.Path(__file__).resolve().parents[1]


def _create_database_if_missing() -> None:
    """The server is there; the test database may not be yet."""
    admin_url = TEST_DATABASE_URL.rsplit("/", 1)[0] + "/postgres"
    name = TEST_DATABASE_URL.rsplit("/", 1)[1]
    admin = create_engine(admin_url, isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        exists = conn.execute(
            text("SELECT 1 FROM pg_database WHERE datname = :name"), {"name": name}
        ).scalar()
        if not exists:
            conn.execute(text(f'CREATE DATABASE "{name}"'))
    admin.dispose()


@pytest.fixture(scope="session")
def engine():
    from alembic import command
    from alembic.config import Config

    _create_database_if_missing()

    cfg = Config(str(API_ROOT / "alembic.ini"))
    cfg.set_main_option("script_location", str(API_ROOT / "alembic"))
    command.upgrade(cfg, "head")

    engine = create_engine(TEST_DATABASE_URL)
    yield engine
    engine.dispose()


@pytest.fixture(autouse=True)
def clean_tables(engine):
    """Each test starts from an empty database."""
    yield
    with engine.begin() as conn:
        conn.execute(text("TRUNCATE password_reset_tokens, support_messages, payments, games, users RESTART IDENTITY CASCADE"))


@pytest.fixture
def db(engine):
    Session = sessionmaker(bind=engine)
    session = Session()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def client(engine):
    from api.app import app
    from api.core.database import get_db

    Session = sessionmaker(bind=engine)

    def override_get_db():
        session = Session()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def user(db):
    """A saved user, for the service-level tests that need an owner."""
    from api.models.user import User
    from api.utils.auth import hash_password

    user = User(
        email="player@example.com",
        username="player",
        hashed_password=hash_password("test-password"),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user
