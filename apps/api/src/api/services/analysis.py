import chess
from concurrent.futures import ThreadPoolExecutor, as_completed
from api.services.chess import get_best_move_service
from api.services.cache import get_cached_analysis, set_cached_analysis


def compare_moves_service(fen: str, moves: list[str]) -> dict:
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

      analysis = get_best_move_service(fen_after)
      evaluation = analysis.get("evaluation", {})

      # Flip the evaluation since get_best_move_service evaluates from the opponent's perspective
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


def analyze_game_history_service(moves: list[str], game_id: str = None) -> dict:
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
    best_before = get_best_move_service(pos["fen_before"])
    best_after = get_best_move_service(pos["fen_after"])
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
    set_cached_analysis(game_id=game_id, analysis={"analysis": full_analysis})

  return {"analysis": full_analysis}