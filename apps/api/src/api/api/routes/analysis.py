from api.core.logging import get_logger
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy.orm import Session
from api.api.models import AnalyzeRequest
from api.api.dependencies import get_current_user
from api.api.rate_limit import engine_rate_limit
from api.core.database import get_db
from api.services.cache import get_cached_analysis
from api.models.user import User
from api.services import entitlements
from api.services.game import get_game
from api.tasks.analysis import analyze_move_background

logger = get_logger(__name__)


analysis_router = APIRouter()


def _require_own_game(db: Session, game_id: str, user: User) -> None:
  try:
    game = get_game(db, game_id, user.id)
  except Exception:
    # A malformed uuid raises inside the driver rather than returning None.
    game = None

  if not game:
    raise HTTPException(status_code=404, detail="Game not found")


@analysis_router.post("/analyze/{game_id}")
async def trigger_analysis(
  game_id: str,
  body: AnalyzeRequest,
  background_tasks: BackgroundTasks,
  db: Session = Depends(get_db),
  current_user: User = Depends(engine_rate_limit),
):
  _require_own_game(db, game_id, current_user)

  # Pro pays for a deeper search on the same engine.
  depth = entitlements.limits_for(current_user).analysis_depth

  logger.info(
    f"Analysis triggered for game_id: {game_id}, moves: {len(body.game_history)}, depth: {depth}"
  )

  background_tasks.add_task(analyze_move_background.delay, game_id, body.game_history, depth)

  logger.info(f"Analysis task queued for game_id: {game_id}")

  return {"status": "analysis started"}


@analysis_router.get("/analyze/{game_id}")
def read_analysis(
  game_id: str,
  db: Session = Depends(get_db),
  current_user: User = Depends(get_current_user),
):
  """Read whatever the background worker has finished analysing so far.

  The result is a list of per-ply classifications, in game order, so entry `i`
  describes move `i`. Returns an empty list while the first pass is still
  running rather than making the client special-case a miss.
  """
  _require_own_game(db, game_id, current_user)

  cached = get_cached_analysis(game_id)
  return cached or {"analysis": []}
