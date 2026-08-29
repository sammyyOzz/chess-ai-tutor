import chess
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


def get_best_move_service(fen: str, difficulty: str | None = None, depth: int | None = None) -> dict:
  """Get the best move for the current board position using Stockfish. Returns the best move in UCI format, the evaluation of the position, and the top 3 moves with their evaluations.

  `difficulty` weakens the engine for gameplay; omit it for analysis.
  `depth` overrides how far the search runs, which is how the free and pro
  plans get shallower and deeper move analysis from the same engine."""

  settings = DIFFICULTY_LEVELS.get(difficulty or "", FULL_STRENGTH)

  stockfish = Stockfish(config.STOCKFISH_PATH)

  stockfish.set_skill_level(settings["skill_level"])
  stockfish.set_depth(depth or settings["depth"])
  stockfish.set_fen_position(fen)
  
  best_move = stockfish.get_best_move()
  evaluation = stockfish.get_evaluation()
  top_moves = stockfish.get_top_moves(3)
  
  return {
    "best_move": best_move,        # e.g. "e2e4"
    "evaluation": evaluation,       # e.g. {"type": "cp", "value": 32}
    "top_moves": top_moves,         # top 3 moves with evaluations
  }

