from api.core.logging import get_logger
from fastapi import Depends, Request, APIRouter, HTTPException
from api.api.models import ComputerMoveRequest, ComputerMoveResponse
from sqlalchemy.orm import Session
from pydantic import BaseModel
from api.agents.tools import get_best_move
from api.core.database import get_db
from api.api.dependencies import get_current_user
from api.api.rate_limit import engine_rate_limit
from api.models.user import User
from api.services.game import IllegalMoveError, create_game, get_game, get_active_games, save_move, undo_move, end_game, delete_game


logger = get_logger(__name__)

game_router = APIRouter()

class SaveMoveRequest(BaseModel):
    from_square: str
    to_square: str
    promotion: str | None = None
    fen_after: str

class EndGameRequest(BaseModel):
    status: str  # completed or abandoned

def format_game(game):
    return {
        "id": str(game.id),
        "fen": game.fen,
        "move_history": game.move_history,
        "status": game.status,
        "created_at": game.created_at.isoformat(),
        "updated_at": game.updated_at.isoformat(),
    }


@game_router.post("/games")
def new_game(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    game = create_game(db, current_user.id)
    return format_game(game)


@game_router.get("/games")
def list_games(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    games = get_active_games(db, current_user.id)
    return [format_game(g) for g in games]


@game_router.get("/games/{game_id}")
def fetch_game(
    game_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    game = get_game(db, game_id, current_user.id)
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    return format_game(game)


@game_router.post("/games/{game_id}/moves")
def add_move(
    game_id: str,
    body: SaveMoveRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    try:
        game = save_move(db, game_id, current_user.id, body.model_dump())
    except IllegalMoveError as exc:
        logger.warning("Rejected move for game_id %s: %s", game_id, exc)
        raise HTTPException(status_code=409, detail=str(exc))
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    return format_game(game)


@game_router.delete("/games/{game_id}", status_code=204)
def remove_game(
    game_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if not delete_game(db, game_id, current_user.id):
        raise HTTPException(status_code=404, detail="Game not found")


@game_router.post("/games/{game_id}/undo")
def undo(
    game_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    game = undo_move(db, game_id, current_user.id)
    if not game:
        raise HTTPException(status_code=404, detail="Game not found or no moves to undo")
    return format_game(game)


@game_router.patch("/games/{game_id}")
def update_game_status(
    game_id: str,
    body: EndGameRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    game = end_game(db, game_id, current_user.id, body.status)
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    return format_game(game)


@game_router.post("/computer-move")
def computer_move(
    payload: ComputerMoveRequest,
    current_user: User = Depends(engine_rate_limit)
):
    best_move = get_best_move(payload.game_state_fen)
    return best_move


