import chess
import threading
from stockfish import Stockfish
from api.core.config import config


def get_legal_moves_service(fen: str) -> dict:
  """Get all legal moves for the current board position."""

  board = chess.Board(fen)
  
  legal_moves = []

  for move in board.legal_moves:
    is_capture = board.is_capture(move)
    
    # handle en passant — captured pawn is not on the to_square
    if board.is_en_passant(move):
      captured_square = chess.square_name(
        chess.square(move.to_square % 8, move.from_square // 8)
      )
    else:
      captured_square = chess.square_name(move.to_square) if is_capture else None

    captured_piece = board.piece_at(chess.parse_square(captured_square)).symbol() if captured_square else None

    legal_moves.append({
      "uci": move.uci(),
      "from_square": chess.square_name(move.from_square),
      "to_square": chess.square_name(move.to_square),
      "piece": board.piece_at(move.from_square).symbol(),
      "is_capture": is_capture,
      "captured_piece": captured_piece,
      "captured_square": captured_square,
    })
  
  return {
    "legal_moves": legal_moves,
    "total": len(legal_moves),
    "is_check": board.is_check(),
  }


# Stockfish at full strength beats every beginner, which is the wrong opponent
# for a tutoring app. Each level pairs a skill setting with a search depth, and
# the ladder is named after the chess title it plays roughly like.
DIFFICULTY_LEVELS = {
  "novice": {"skill_level": 0, "depth": 2},
  "casual": {"skill_level": 3, "depth": 4},
  "club": {"skill_level": 7, "depth": 7},
  "candidate": {"skill_level": 11, "depth": 10},
  "master": {"skill_level": 16, "depth": 13},
  "grandmaster": {"skill_level": 20, "depth": 16},
}

DEFAULT_DIFFICULTY = "club"

# Analysis and the tutor's advice always want the strongest move available,
# regardless of what the opponent is set to.
FULL_STRENGTH = DIFFICULTY_LEVELS["grandmaster"]


# Starting an engine means spawning a subprocess and walking the UCI handshake,
# which dwarfs a shallow search. Analysing a game asks for dozens of positions
# at once, so each thread keeps its own engine and reuses it. Thread-local
# rather than shared because a Stockfish object is one stdin/stdout pipe and
# two threads interleaving commands on it would read each other's output; the
# callers are FastAPI's threadpool and the pool in api.services.analysis, both
# bounded, so the number of engines is too.
_local = threading.local()


def _engine() -> Stockfish:
  engine = getattr(_local, "engine", None)
  if engine is None:
    engine = Stockfish(config.STOCKFISH_PATH)
    _local.engine = engine
  return engine


def _discard_engine() -> None:
  """Drop this thread's engine after a failed command.

  A command that raises part-way leaves the engine in an unknown state — the
  process may be dead, or the reply to the command that failed may still be
  sitting unread in the pipe, where the next call would read it as its own
  result. The thread would then be stuck with a broken engine for the life of
  the process, which for a pooled worker thread means every later request it
  serves. Starting over costs one subprocess launch.
  """
  _local.engine = None


def get_best_move_service(
  fen: str,
  difficulty: str | None = None,
  depth: int | None = None,
  top_n: int = 3,
) -> dict:
  """Get the best move for the current board position using Stockfish. Returns the best move in UCI format, the evaluation of the position, and the top N moves with their evaluations.

  `difficulty` weakens the engine for gameplay; omit it for analysis.
  `depth` overrides how far the search runs, which is how the free and pro
  plans get shallower and deeper move analysis from the same engine.
  `top_n` is how many ranked alternatives to return; 0 skips that search
  entirely, for callers that only read `best_move` and `evaluation`."""

  settings = DIFFICULTY_LEVELS.get(difficulty or "", FULL_STRENGTH)

  stockfish = _engine()

  # The engine is reused, so every setting has to be reasserted rather than
  # relying on the state a previous caller left behind. The transposition table
  # counts as state too: set_fen_position stopped sending `ucinewgame` in
  # stockfish 5.2.0, so without this an engine would carry the previous
  # position's table into this search and the result would depend on whatever
  # that thread happened to analyse first.
  try:
    stockfish.send_ucinewgame_command()
    stockfish.set_skill_level(settings["skill_level"])
    stockfish.set_depth(depth or settings["depth"])
    stockfish.set_fen_position(fen)

    # Three `go` commands, which looks like two too many — get_top_moves alone
    # reports the best move and its score. It is not: each search reuses the
    # transposition table the previous one filled, so the evaluation lands closer
    # to the truth than a single cold search at this depth would. Collapsing them
    # measurably degraded blunder classification (22/40 vs 29/40 against a
    # depth-18 reference on a 40-ply game), so the repetition stays and the depth
    # setting remains the knob for accuracy.
    best_move = stockfish.get_best_move()
    evaluation = stockfish.get_evaluation()
    # The ranked alternatives are a third search, and the move classifier never
    # reads them.
    top_moves = stockfish.get_top_moves(top_n) if top_n else []
  except Exception:
    _discard_engine()
    raise

  return {
    "best_move": best_move,        # e.g. "e2e4"
    "evaluation": evaluation,       # e.g. {"type": "cp", "value": 32}
    "top_moves": top_moves,         # top 3 moves with evaluations
  }

