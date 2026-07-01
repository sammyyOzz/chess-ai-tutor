from api.core.logging import get_logger
from fastapi import Request, APIRouter
from api.api.models import ComputerMoveRequest, ComputerMoveResponse
from api.agents.tools import get_best_move

logger = get_logger(__name__)

router = APIRouter()


@router.post("/computer-move")
def computer_move(request: Request, payload: ComputerMoveRequest) -> ComputerMoveResponse:
  best_move = get_best_move(payload.game_state_fen)

  return best_move



game_router = APIRouter()
game_router.include_router(router, prefix="")
