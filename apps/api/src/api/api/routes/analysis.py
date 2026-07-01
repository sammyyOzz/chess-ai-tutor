from api.core.logging import get_logger
from fastapi import APIRouter
from fastapi import BackgroundTasks
from api.api.models import AnalyzeRequest
from api.tasks.analysis import analyze_move_background

logger = get_logger(__name__)


router = APIRouter()

@router.post("/analyze/{game_id}")
async def trigger_analysis(game_id: str, body: AnalyzeRequest, background_tasks: BackgroundTasks):
  logger.info(f"Analysis triggered for game_id: {game_id}, moves: {len(body.game_history)}")

  background_tasks.add_task(analyze_move_background.delay, game_id, body.game_history)

  logger.info(f"Analysis task queued for game_id: {game_id}")
  
  return {"status": "analysis started"}


analysis_router = APIRouter()
analysis_router.include_router(router, prefix="")
