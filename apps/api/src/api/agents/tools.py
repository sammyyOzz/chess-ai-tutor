import chess

def update_fen(fen: str, from_square: str, to_square: str, promotion: str = "q") -> str:
  board = chess.Board(fen)
  move = chess.Move.from_uci(f"{from_square}{to_square}{promotion}")
  
  if move not in board.legal_moves:
    raise ValueError(f"Illegal move: {from_square}{to_square}")
  
  board.push(move)
  return board.fen()