"""Blunder thresholds, and the cache pruning that take-backs need."""
from unittest.mock import patch

import chess
import pytest

from api.services.analysis import _reusable_prefix, analyze_game_history_service


def fens_for(moves: list[str]) -> list[tuple[str, str]]:
    """The (before, after) FEN pair each move is evaluated against."""
    board = chess.Board()
    pairs = []
    for uci in moves:
        before = board.fen()
        board.push(chess.Move.from_uci(uci))
        pairs.append((before, board.fen()))
    return pairs


def stub_engine(evaluations: dict[str, int]):
    """Stands in for Stockfish, returning a centipawn score per FEN."""

    def fake(fen, *args, **kwargs):
        return {
            "best_move": "e2e4",
            "evaluation": {"type": "cp", "value": evaluations[fen]},
        }

    return patch("api.services.analysis.get_best_move_service", side_effect=fake)


def classify(best_eval: int, eval_after: int) -> str:
    """Runs one move through the analyser with the engine stubbed out.

    `eval_after` is from the opponent's perspective, which is how the engine
    reports it; the service flips it before measuring the loss.
    """
    (before, after), = fens_for(["e2e4"])
    with stub_engine({before: best_eval, after: eval_after}):
        result = analyze_game_history_service(["e2e4"])
    return result["analysis"][0]["classification"]


def test_a_move_that_holds_the_evaluation_is_good():
    assert classify(best_eval=50, eval_after=-50) == "good"


def test_a_move_that_gains_ground_is_good():
    assert classify(best_eval=50, eval_after=-200) == "good"


def test_losing_50_centipawns_is_an_inaccuracy():
    assert classify(best_eval=0, eval_after=50) == "inaccuracy"


def test_losing_150_centipawns_is_a_mistake():
    assert classify(best_eval=0, eval_after=150) == "mistake"


def test_losing_300_centipawns_is_a_blunder():
    assert classify(best_eval=0, eval_after=300) == "blunder"


@pytest.mark.parametrize(
    "loss, expected",
    [
        (49, "good"),
        (50, "inaccuracy"),
        (149, "inaccuracy"),
        (150, "mistake"),
        (299, "mistake"),
        (300, "blunder"),
    ],
)
def test_threshold_boundaries(loss, expected):
    """The thresholds are inclusive, so the boundary values matter."""
    assert classify(best_eval=0, eval_after=loss) == expected


def test_the_reported_loss_is_the_centipawns_given_away():
    (before, after), = fens_for(["e2e4"])
    with stub_engine({before: 20, after: 180}):
        result = analyze_game_history_service(["e2e4"])

    assert result["analysis"][0]["eval_loss"] == -200


# --- cache pruning -----------------------------------------------------------
#
# The cache is keyed by ply and only ever appended to, so a take-back leaves
# entries describing moves that are no longer played.


def entries(*moves):
    return [{"move": m} for m in moves]


def test_an_untouched_cache_is_fully_reusable():
    assert _reusable_prefix(entries("e2e4", "e7e5"), ["e2e4", "e7e5"]) == 2


def test_a_take_back_keeps_the_moves_still_played():
    """Two moves cached, one taken back: the first entry still describes the
    game, the second does not exist any more."""
    assert _reusable_prefix(entries("e2e4", "e7e5"), ["e2e4"]) == 1


def test_a_different_line_is_dropped_from_the_divergence():
    """Playing something else at ply 1 makes the cached entry describe the
    wrong move — this is the case that left a quiet move flagged as a blunder."""
    assert _reusable_prefix(entries("e2e4", "e7e5"), ["e2e4", "c7c5"]) == 1


def test_diverging_at_the_first_move_reuses_nothing():
    assert _reusable_prefix(entries("e2e4"), ["d2d4"]) == 0


def test_an_empty_cache_reuses_nothing():
    assert _reusable_prefix([], ["e2e4"]) == 0


def test_moves_beyond_the_cache_are_analysed():
    assert _reusable_prefix(entries("e2e4"), ["e2e4", "e7e5"]) == 1


def test_only_the_moves_after_the_divergence_are_re_analysed():
    """The end-to-end version of the pruning: the stale entry is dropped and
    the replacement move is analysed against the real position."""
    moves = ["e2e4", "c7c5"]
    pairs = fens_for(moves)
    evaluations = {pairs[0][0]: 0, pairs[0][1]: 0, pairs[1][0]: 0, pairs[1][1]: 400}

    cached = {"analysis": [{"move": "e2e4", "classification": "good", "eval_loss": 0}]}

    with patch("api.services.analysis.get_cached_analysis", return_value=cached), patch(
        "api.services.analysis.set_cached_analysis"
    ) as write_cache, stub_engine(evaluations):
        result = analyze_game_history_service(moves, game_id="game-1")

    assert [a["move"] for a in result["analysis"]] == ["e2e4", "c7c5"]
    assert result["analysis"][1]["classification"] == "blunder"
    write_cache.assert_called_once()


def test_a_pruned_cache_is_written_back_even_with_nothing_new_to_analyse():
    """A take-back with no replacement move still has to overwrite the cache,
    or the stale entries come back on the next request."""
    cached = {
        "analysis": [
            {"move": "e2e4", "classification": "good", "eval_loss": 0},
            {"move": "e7e5", "classification": "good", "eval_loss": 0},
        ]
    }

    with patch("api.services.analysis.get_cached_analysis", return_value=cached), patch(
        "api.services.analysis.set_cached_analysis"
    ) as write_cache:
        result = analyze_game_history_service(["e2e4"], game_id="game-1")

    assert [a["move"] for a in result["analysis"]] == ["e2e4"]
    write_cache.assert_called_once()
