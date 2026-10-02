from sqlalchemy.orm import Session
from api.models.game import Game
import chess
from langgraph.checkpoint.postgres import PostgresSaver
from api.core.config import config
from api.utils.game import format_langgraph_messages

class IllegalMoveError(Exception):
    """Raised when a submitted move is not legal in the game's current position."""

STARTING_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"


def create_game(db: Session, user_id: str, difficulty: str = "club") -> Game:
    game = Game(
        user_id=user_id,
        fen=STARTING_FEN,
        move_history=[],
        undone_moves=[],
        status="active",
        difficulty=difficulty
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
    # Playing on from a taken-back position abandons the line that was undone,
    # the same way an editor drops its redo stack once you type.
    game.undone_moves = []
    db.commit()
    db.refresh(game)
    return game

def undo_move(db: Session, game_id: str, user_id: str) -> Game | None:
    game = get_game(db, game_id, user_id, for_update=True)
    if not game or len(game.move_history) == 0:
        return None

    history = list(game.move_history)
    undone = history.pop()

    game.move_history = history
    # Oldest first, so a redo replays them in the order they were played.
    game.undone_moves = [undone, *list(game.undone_moves or [])]
    game.fen = history[-1]["fen_after"] if history else STARTING_FEN
    db.commit()
    db.refresh(game)
    return game


def redo_move(db: Session, game_id: str, user_id: str) -> Game | None:
    """Replays the oldest taken-back move, validating it against the stored
    position like any other move."""
    game = get_game(db, game_id, user_id, for_update=True)
    if not game or not game.undone_moves:
        return None

    undone = list(game.undone_moves)
    move = undone.pop(0)

    board = chess.Board(game.fen)
    parsed = _parse_move(board, move)
    board.push(parsed)

    game.move_history = [*list(game.move_history), move]
    game.undone_moves = undone
    game.fen = board.fen()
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

def update_game(
    db: Session,
    game_id: str,
    user_id: str,
    status: str | None = None,
) -> Game | None:
    """Patches the fields a player can change from the game screen.

    Difficulty is not among them: it is chosen when the game is created and
    stays put for the whole game.
    """
    game = get_game(db, game_id, user_id)
    if not game:
        return None
    if status is not None:
        game.status = status
    db.commit()
    db.refresh(game)
    return game


def get_game_messages(game_id: str):
  postgres_saver_config = {"configurable": {"thread_id": game_id}}

  with PostgresSaver.from_conn_string(config.DATABASE_URL) as checkpointer:
    tup = checkpointer.get_tuple(postgres_saver_config)

  if tup is None:
    return []

  messages = tup.checkpoint["channel_values"].get("messages", [])
  return format_langgraph_messages(messages)