from sqlalchemy.orm import Session
from api.models.game import Game
import chess
import uuid


class IllegalMoveError(Exception):
    """Raised when a submitted move is not legal in the game's current position."""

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

def get_game(db: Session, game_id: str, user_id: str, for_update: bool = False) -> Game | None:
    query = db.query(Game).filter(
        Game.id == game_id,
        Game.user_id == user_id
    )
    if for_update:
        # lock the row so concurrent read-modify-writes of move_history cannot interleave
        query = query.with_for_update()
    return query.first()

def get_games(db: Session, user_id: str) -> list[Game]:
    """Every game the user has, newest first.

    Finished games stay listed so they can be reopened and reviewed — the start
    screen already renders a status badge for them.
    """
    return db.query(Game).filter(
        Game.user_id == user_id
    ).order_by(Game.updated_at.desc()).all()

def _parse_move(board: chess.Board, move: dict) -> chess.Move:
    """Resolve a client move against `board`, rejecting anything not legal there."""
    promotion = move.get("promotion")
    uci = f"{move['from_square']}{move['to_square']}{promotion or ''}"

    try:
        parsed = chess.Move.from_uci(uci)
    except ValueError:
        raise IllegalMoveError(f"Malformed move: {uci}")

    # the client promotes to a queen by default and sends no promotion field
    if parsed not in board.legal_moves and promotion is None:
        parsed = chess.Move(parsed.from_square, parsed.to_square, promotion=chess.QUEEN)

    if parsed not in board.legal_moves:
        raise IllegalMoveError(f"Illegal move {uci} in position {board.fen()}")

    return parsed


def save_move(db: Session, game_id: str, user_id: str, move: dict) -> Game | None:
    game = get_game(db, game_id, user_id, for_update=True)
    if not game:
        return None

    # the stored position is authoritative; fen_after from the client is ignored
    board = chess.Board(game.fen)
    parsed = _parse_move(board, move)
    board.push(parsed)

    history = list(game.move_history)
    history.append({
        "from_square": chess.square_name(parsed.from_square),
        "to_square": chess.square_name(parsed.to_square),
        "promotion": chess.piece_symbol(parsed.promotion) if parsed.promotion else None,
        "fen_after": board.fen(),
    })

    game.move_history = history
    game.fen = board.fen()
    db.commit()
    db.refresh(game)
    return game

def undo_move(db: Session, game_id: str, user_id: str) -> Game | None:
    game = get_game(db, game_id, user_id, for_update=True)
    if not game or len(game.move_history) == 0:
        return None

    history = list(game.move_history)
    history.pop()

    game.move_history = history
    game.fen = history[-1]["fen_after"] if history else "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
    db.commit()
    db.refresh(game)
    return game

def delete_game(db: Session, game_id: str, user_id: str) -> bool:
    game = get_game(db, game_id, user_id)
    if not game:
        return False
    db.delete(game)
    db.commit()
    return True

def end_game(db: Session, game_id: str, user_id: str, status: str) -> Game | None:
    game = get_game(db, game_id, user_id)
    if not game:
        return None
    game.status = status
    db.commit()
    db.refresh(game)
    return game