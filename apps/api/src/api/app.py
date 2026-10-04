from contextlib import asynccontextmanager

from api.core.logging import setup_logging, get_logger

from fastapi import FastAPI
from api.api.middleware import RequestIDMiddleware
from fastapi.middleware.cors import CORSMiddleware

from api.api.routes.game import game_router
from api.api.routes.analysis import analysis_router
from api.api.routes.chat import chat_router
from api.api.routes.auth import auth_router
from api.api.routes.admin import admin_router
from api.api.routes.support import support_router
from api.api.routes.billing import billing_router
from api.api.routes.health import health_router
from api.core.config import config
from api.core.database import SessionLocal
from api.core.seed import seed_admin


setup_logging()
logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Migrations have already run by the time uvicorn starts (see the api
    service's command in docker-compose.yml), so the admin account can be
    created here."""
    db = SessionLocal()
    try:
        seed_admin(db)
    except Exception:
        # A missing admin must not stop the API serving everyone else.
        logger.exception("Admin seeding failed")
    finally:
        db.close()
    yield


app = FastAPI(lifespan=lifespan)

app.add_middleware(RequestIDMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(game_router, prefix="/api/v1")
app.include_router(analysis_router, prefix="/api/v1")
app.include_router(chat_router, prefix="/api/v1")
app.include_router(auth_router, prefix="/api/v1")
app.include_router(billing_router, prefix="/api/v1")
app.include_router(admin_router, prefix="/api/v1")
app.include_router(support_router, prefix="/api/v1")
# Unprefixed: probes should not have to know the API version.
app.include_router(health_router)