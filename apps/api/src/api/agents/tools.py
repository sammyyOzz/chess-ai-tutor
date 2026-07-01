from langchain_core.tools import tool
from api.services.chess import get_legal_moves_service, get_best_move_service
from api.services.analysis import analyze_game_history_service, compare_moves_service


# @tool
def get_legal_moves(fen: str) -> dict:
  """Get all legal moves for the current board position."""
  return get_legal_moves_service(fen)

# @tool
def get_best_move(fen: str) -> dict:
  """Get the best move for the current board position."""
  return get_best_move_service(fen)

# @tool
def analyze_game_history(moves: list[str], game_id: str = None) -> dict:
  """Analyze each move in the game history and flag mistakes or blunders."""
  return analyze_game_history_service(moves, game_id)

# @tool
def compare_moves(fen: str, moves: list[str]) -> dict:
  """Compare multiple moves and rank them by engine evaluation."""
  return compare_moves_service(fen, moves)
