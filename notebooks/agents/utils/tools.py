import chess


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