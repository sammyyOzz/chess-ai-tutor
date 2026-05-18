from fastapi import Request, APIRouter

import logging


logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger(__name__)


agent_router = APIRouter()


@agent_router.post("/test")
def test_endpoint(request: Request, payload: dict) -> dict:

  return {"message": f"Test endpoint is working, returns input: {payload.get('data')}"}


api_router = APIRouter()
api_router.include_router(agent_router, prefix="/agent", tags=["agent"])
