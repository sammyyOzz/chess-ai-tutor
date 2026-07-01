from api.core.logging import get_logger
from fastapi import Depends, Request, APIRouter
from api.api.models import ComputerMoveRequest, ComputerMoveResponse
from api.agents.tools import get_best_move
from api.api.dependencies import get_current_user
from api.models.user import User


logger = get_logger(__name__)

game_router = APIRouter()


@game_router.post("/computer-move")
def computer_move(
    payload: ComputerMoveRequest,
    current_user: User = Depends(get_current_user)
):
    best_move = get_best_move(payload.game_state_fen)
    return best_move


