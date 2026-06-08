import chess
from stockfish import Stockfish
import os


def update_fen(fen: str, from_square: str, to_square: str, promotion: str | None = None) -> str:
  """Update the FEN string to match the new positioning"""
  
  board = chess.Board(fen)
  
  uci = f"{from_square}{to_square}"
  
  # only append promotion if it's actually a pawn promotion move
  if promotion:
    from_sq = chess.parse_square(from_square)
    to_sq = chess.parse_square(to_square)
    piece = board.piece_at(from_sq)
    is_promotion = (
      piece is not None
      and piece.piece_type == chess.PAWN
      and chess.square_rank(to_sq) in (0, 7)
    )
    if is_promotion:
      uci += promotion

  move = chess.Move.from_uci(uci)

  if move not in board.legal_moves:
    raise ValueError(f"Illegal move: {uci}")

  board.push(move)
  
  return board.fen()


def get_legal_moves(fen: str) -> dict:
    """Get all legal moves for the current board position. Use this to verify a move is legal before calling update_fen, or when the user's command is ambiguous and you need to check what moves are available for a specific piece."""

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
    
    return {"legal_moves": legal_moves, "total": len(legal_moves)}


def get_best_move(fen: str) -> dict:
  """Get the best move for the current board position using Stockfish. Returns the best move in UCI format, the evaluation of the position, and the top 3 moves with their evaluations."""

  stockfish = Stockfish(path=os.getenv("STOCKFISH_PATH"))

  depth = 15 # adjust depth as needed; higher depth means stronger moves but slower response time
  
  stockfish.set_depth(depth)
  stockfish.set_fen_position(fen)
  
  best_move = stockfish.get_best_move()
  evaluation = stockfish.get_evaluation()
  top_moves = stockfish.get_top_moves(3)
  
  return {
    "best_move": best_move,        # e.g. "e2e4"
    "evaluation": evaluation,       # e.g. {"type": "cp", "value": 32}
    "top_moves": top_moves,         # top 3 moves with evaluations
  }