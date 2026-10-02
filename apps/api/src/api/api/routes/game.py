from api.core.logging import get_logger
from fastapi import Depends, Request, APIRouter, HTTPException
from api.api.models import ComputerMoveRequest, ComputerMoveResponse, Difficulty
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Literal
from api.services.chess import get_best_move_service
from api.core.database import get_db
from api.api.dependencies import get_current_user
from api.api.rate_limit import engine_rate_limit
from api.models.user import User
from api.services import entitlements
from api.services.game import IllegalMoveError, create_game, get_game, get_games, save_move, undo_move, redo_move, update_game, delete_game
from api.services.game import get_game_messages


logger = get_logger(__name__)

game_router = APIRouter()

class SaveMoveRequest(BaseModel):
    from_square: str
    to_square: str
    promotion: str | None = None
    fen_after: str

class UpdateGameRequest(BaseModel):
    # Difficulty is deliberately absent: it is fixed when the game is created,
    # so a player cannot soften the engine partway through a game.
    status: Literal["active", "completed", "abandoned"] | None = None

class NewGameRequest(BaseModel):
    difficulty: Difficulty = "club"

def format_game(game):
    return {
        "id": str(game.id),
        "fen": game.fen,
        "move_history": game.move_history,
        "undone_moves": game.undone_moves or [],
        "status": game.status,
        "difficulty": game.difficulty,
        "created_at": game.created_at.isoformat(),
        "updated_at": game.updated_at.isoformat(),
    }


@game_router.post("/games")
def new_game(
    body: NewGameRequest | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    limit = entitlements.limits_for(current_user).saved_games
    if limit is not None and len(get_games(db, current_user.id)) >= limit:
        raise HTTPException(
            status_code=402,
            detail={
                "code": "saved_games_limit",
                "message": (
                    f"The free plan keeps {limit} games. Delete one, "
                    "or upgrade to Pro for unlimited saved games."
                ),
            },
        )

    difficulty = body.difficulty if body else "club"
    game = create_game(db, current_user.id, difficulty)
    return format_game(game)


@game_router.get("/games")
def list_games(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    games = get_games(db, current_user.id)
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


@game_router.get("/games/{game_id}/messages")
def fetch_game_messages(
    game_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    game = get_game(db, game_id, current_user.id)
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")    

    messages = get_game_messages(game_id)

    return messages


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


@game_router.post("/games/{game_id}/redo")
def redo(
    game_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    try:
        game = redo_move(db, game_id, current_user.id)
    except IllegalMoveError as exc:
        logger.warning("Rejected redo for game_id %s: %s", game_id, exc)
        raise HTTPException(status_code=409, detail=str(exc))
    if not game:
        raise HTTPException(status_code=404, detail="Game not found or no moves to redo")
    return format_game(game)


@game_router.patch("/games/{game_id}")
def patch_game(
    game_id: str,
    body: UpdateGameRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    game = update_game(db, game_id, current_user.id, body.status)
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    return format_game(game)


@game_router.post("/computer-move")
def computer_move(
    payload: ComputerMoveRequest,
    current_user: User = Depends(engine_rate_limit)
):
    return get_best_move_service(payload.game_state_fen, payload.difficulty)


