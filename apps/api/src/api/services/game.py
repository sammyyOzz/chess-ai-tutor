from sqlalchemy.orm import Session
from api.models.game import Game
import uuid

def create_game(db: Session, user_id: str) -> Game:
    game = Game(
        user_id=user_id,
        fen="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        move_history=[],
        status="active"
    )
    db.add(game)
    db.commit()
    db.refresh(game)
    return game

def get_game(db: Session, game_id: str, user_id: str) -> Game | None:
    return db.query(Game).filter(
        Game.id == game_id,
        Game.user_id == user_id
    ).first()

def get_active_games(db: Session, user_id: str) -> list[Game]:
    return db.query(Game).filter(
        Game.user_id == user_id,
        Game.status == "active"
    ).order_by(Game.updated_at.desc()).all()

def save_move(db: Session, game_id: str, user_id: str, move: dict) -> Game | None:
    game = get_game(db, game_id, user_id)
    if not game:
        return None

    history = list(game.move_history)
    history.append(move)

    game.move_history = history
    game.fen = move["fen_after"]
    db.commit()
    db.refresh(game)
    return game

def undo_move(db: Session, game_id: str, user_id: str) -> Game | None:
    game = get_game(db, game_id, user_id)
    if not game or len(game.move_history) == 0:
        return None

    history = list(game.move_history)
    history.pop()

    game.move_history = history
    game.fen = history[-1]["fen_after"] if history else "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
    db.commit()
    db.refresh(game)
    return game

def end_game(db: Session, game_id: str, user_id: str, status: str) -> Game | None:
    game = get_game(db, game_id, user_id)
    if not game:
        return None
    game.status = status
    db.commit()
    db.refresh(game)
    return game