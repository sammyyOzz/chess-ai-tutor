import chess

def fen_to_piece_map(fen: str) -> dict[str, str]:
  board = chess.Board(fen)

  return {
    chess.square_name(square): piece.symbol()
    for square, piece in board.piece_map().items()
  }