import chess
from stockfish import Stockfish
import os
import json
from api.utils.redis import redis_client
from concurrent.futures import ThreadPoolExecutor, as_completed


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

def compare_moves(fen: str, moves: list[str]) -> dict:
  """Compare multiple moves and rank them by engine evaluation."""

  board = chess.Board(fen)
  results = []

  for uci in moves:
    try:
      move = chess.Move.from_uci(uci)
      if move not in board.legal_moves:
        results.append({
          "move": uci,
          "legal": False,
          "evaluation": None,
          "mate": None,
        })
        continue

      board.push(move)
      fen_after = board.fen()
      board.pop()

      analysis = get_best_move(fen_after)
      evaluation = analysis.get("evaluation", {})

      # Flip the evaluation since get_best_move evaluates from the opponent's perspective
      cp = evaluation.get("value")
      if evaluation.get("type") == "cp" and cp is not None:
        cp = -cp

      results.append({
        "move": uci,
        "legal": True,
        "evaluation": cp,
        "mate": -evaluation.get("value") if evaluation.get("type") == "mate" else None,
      })

    except Exception as e:
      results.append({
        "move": uci,
        "legal": False,
        "evaluation": None,
        "mate": None,
        "error": str(e)
      })

  results.sort(key=lambda x: (
    x["evaluation"] is None,
    -(x["evaluation"] or 0)
  ))

  return {"comparisons": results}


def get_cached_analysis(game_id: str) -> dict | None:
    cached = redis_client.get(f"analysis:{game_id}")
    if cached:
      return json.loads(cached)
    return None

def analyze_game_history(moves: list[str], game_id: str = None) -> dict:
  """Analyze each move in the game history and flag mistakes or blunders."""

  already_analyzed = 0
  cached_analysis = []

  if game_id:
    cached = get_cached_analysis(game_id)
    if cached:
      cached_analysis = cached.get("analysis", [])
      already_analyzed = len(cached_analysis)
      if already_analyzed >= len(moves):
        return cached

  board = chess.Board()
  for i in range(already_analyzed):
    board.push(chess.Move.from_uci(moves[i]))

  positions = []
  for move_uci in moves[already_analyzed:]:
    fen_before = board.fen()
    move = chess.Move.from_uci(move_uci)
    board.push(move)
    fen_after = board.fen()
    positions.append({
      "move": move_uci,
      "fen_before": fen_before,
      "fen_after": fen_after,
    })

  def evaluate_position(pos):
    best_before = get_best_move(pos["fen_before"])
    best_after = get_best_move(pos["fen_after"])
    return {
      "move": pos["move"],
      "best_before": best_before,
      "best_after": best_after,
    }

  evaluations = {}
  if positions:
    with ThreadPoolExecutor(max_workers=8) as executor:
      futures = {executor.submit(evaluate_position, pos): pos for pos in positions}
      for future in as_completed(futures):
        result = future.result()
        evaluations[result["move"]] = result

  new_analysis = []
  for pos in positions:
    ev = evaluations[pos["move"]]
    best_move = ev["best_before"].get("best_move")
    best_eval = ev["best_before"].get("evaluation", {}).get("value", 0)
    eval_after = ev["best_after"].get("evaluation", {}).get("value", 0)
    eval_after_flipped = -eval_after
    loss = eval_after_flipped - best_eval

    if loss <= -300:
      classification = "blunder"
    elif loss <= -150:
      classification = "mistake"
    elif loss <= -50:
      classification = "inaccuracy"
    else:
      classification = "good"

    new_analysis.append({
      "move": pos["move"],
      "best_move": best_move,
      "classification": classification,
      "eval_loss": loss,
    })

  full_analysis = cached_analysis + new_analysis

  if game_id:
    redis_client.set(f"analysis:{game_id}", json.dumps({"analysis": full_analysis}))

  return {"analysis": full_analysis}