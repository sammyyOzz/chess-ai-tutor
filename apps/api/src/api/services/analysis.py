import chess
from concurrent.futures import ThreadPoolExecutor, as_completed
from api.services.chess import get_best_move_service
from api.services.cache import get_cached_analysis, set_cached_analysis


def compare_moves_service(fen: str, moves: list[str]) -> dict:
  """Compare multiple moves and rank them by engine evaluation."""

  board = chess.Board(fen)

  # Resolve the position each move leads to up front; the engine calls that
  # follow are independent, so they run together rather than one at a time.
  # This is the comparison the tutor asks for mid-conversation, so its latency
  # is felt directly.
  candidates = []
  for uci in moves:
    try:
      move = chess.Move.from_uci(uci)
      if move not in board.legal_moves:
        candidates.append({"move": uci, "fen_after": None, "error": None})
        continue
      board.push(move)
      candidates.append({"move": uci, "fen_after": board.fen(), "error": None})
      board.pop()
    except Exception as e:
      candidates.append({"move": uci, "fen_after": None, "error": str(e)})

  def evaluate(candidate):
    try:
      analysis = get_best_move_service(candidate["fen_after"])
      evaluation = analysis.get("evaluation", {})

      # Flip the evaluation since get_best_move_service evaluates from the opponent's perspective
      cp = evaluation.get("value")
      if evaluation.get("type") == "cp" and cp is not None:
        cp = -cp

      return {
        "move": candidate["move"],
        "legal": True,
        "evaluation": cp,
        "mate": -evaluation.get("value") if evaluation.get("type") == "mate" else None,
      }
    except Exception as e:
      return {
        "move": candidate["move"],
        "legal": False,
        "evaluation": None,
        "mate": None,
        "error": str(e)
      }

  legal = [c for c in candidates if c["fen_after"] is not None]
  evaluated = {}
  if legal:
    with ThreadPoolExecutor(max_workers=8) as executor:
      futures = {executor.submit(evaluate, c): c for c in legal}
      for future in as_completed(futures):
        result = future.result()
        evaluated[result["move"]] = result

  results = []
  for candidate in candidates:
    if candidate["fen_after"] is None:
      entry = {
        "move": candidate["move"],
        "legal": False,
        "evaluation": None,
        "mate": None,
      }
      if candidate["error"] is not None:
        entry["error"] = candidate["error"]
      results.append(entry)
    else:
      results.append(evaluated[candidate["move"]])

  results.sort(key=lambda x: (
    x["evaluation"] is None,
    -(x["evaluation"] or 0)
  ))

  return {"comparisons": results}


def _reusable_prefix(cached_analysis: list[dict], moves: list[str], depth: int | None = None) -> int:
  """How many leading cached entries still describe this game.

  The cache is keyed by ply and only ever appended to, so a take-back leaves
  entries describing moves that are no longer played. If the player then tries
  a different line, the entry at that ply describes the wrong move entirely.
  Both cases show up as the cached move no longer matching the actual one.

  An entry analysed shallower than we are asking for is dropped too, so a
  player who upgrades to pro sees their whole game re-read at the deeper
  setting rather than only their next few moves.
  """
  for i in range(min(len(cached_analysis), len(moves))):
    entry = cached_analysis[i]
    if entry.get("move") != moves[i]:
      return i
    if depth is not None and (entry.get("depth") or 0) < depth:
      return i
  return min(len(cached_analysis), len(moves))


def analyze_game_history_service(moves: list[str], game_id: str = None, depth: int | None = None) -> dict:
  """Analyze each move in the game history and flag mistakes or blunders.

  `depth` is the plan's analysis depth; see api.services.entitlements."""

  cached_entries = []

  if game_id:
    cached = get_cached_analysis(game_id)
    if cached:
      cached_entries = cached.get("analysis", [])

  reusable = _reusable_prefix(cached_entries, moves, depth)
  cached_analysis = cached_entries[:reusable]
  already_analyzed = len(cached_analysis)
  # Anything dropped was describing a line that is no longer on the board.
  cache_was_stale = len(cached_entries) != already_analyzed

  if already_analyzed == len(moves):
    result = {"analysis": cached_analysis}
    if game_id and cache_was_stale:
      set_cached_analysis(game_id=game_id, analysis=result)
    return result

  board = chess.Board()
  for i in range(already_analyzed):
    board.push(chess.Move.from_uci(moves[i]))

  # The position a move leads to is the position the next move starts from, so
  # a run of N moves touches N+1 distinct positions rather than 2N. Collect
  # them once, in order, and let each move read the pair it needs.
  positions = []
  fens = [board.fen()]
  for move_uci in moves[already_analyzed:]:
    move = chess.Move.from_uci(move_uci)
    board.push(move)
    fens.append(board.fen())
    positions.append({
      "move": move_uci,
      "fen_before": fens[-2],
      "fen_after": fens[-1],
    })

  def evaluate_position(fen):
    # Classification reads only the best move and its score, so the ranked
    # alternatives are a search this path can skip.
    return fen, get_best_move_service(fen, depth=depth, top_n=0)

  evaluations = {}
  if positions:
    with ThreadPoolExecutor(max_workers=8) as executor:
      futures = [executor.submit(evaluate_position, fen) for fen in fens]
      for future in as_completed(futures):
        fen, result = future.result()
        evaluations[fen] = result

  new_analysis = []
  for pos in positions:
    before = evaluations[pos["fen_before"]]
    after = evaluations[pos["fen_after"]]
    best_move = before.get("best_move")
    best_eval = before.get("evaluation", {}).get("value", 0)
    eval_after = after.get("evaluation", {}).get("value", 0)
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
      # Recorded so an upgrade can tell shallow entries from deep ones.
      "depth": depth,
    })

  full_analysis = cached_analysis + new_analysis

  if game_id:
    set_cached_analysis(game_id=game_id, analysis={"analysis": full_analysis})

  return {"analysis": full_analysis}