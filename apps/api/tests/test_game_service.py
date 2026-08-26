"""Move validation and the take-back stack in services/game.py."""
import pytest

from api.services.game import (
    IllegalMoveError,
    STARTING_FEN,
    create_game,
    redo_move,
    save_move,
    undo_move,
    update_game,
)


def move(from_square, to_square, promotion=None, fen_after="ignored"):
    return {
        "from_square": from_square,
        "to_square": to_square,
        "promotion": promotion,
        "fen_after": fen_after,
    }


def uci(game):
    return [m["from_square"] + m["to_square"] for m in game.move_history]


def test_legal_move_is_recorded_and_advances_the_position(db, user):
    game = create_game(db, user.id)

    game = save_move(db, game.id, user.id, move("e2", "e4"))

    assert uci(game) == ["e2e4"]
    assert game.fen.startswith("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b")


def test_illegal_move_is_rejected(db, user):
    game = create_game(db, user.id)

    # A knight cannot reach e4 from b1.
    with pytest.raises(IllegalMoveError):
        save_move(db, game.id, user.id, move("b1", "e4"))


def test_malformed_move_is_rejected(db, user):
    game = create_game(db, user.id)

    with pytest.raises(IllegalMoveError):
        save_move(db, game.id, user.id, move("zz", "99"))


def test_move_for_the_wrong_side_is_rejected(db, user):
    """White to play, so a black move must not be accepted."""
    game = create_game(db, user.id)

    with pytest.raises(IllegalMoveError):
        save_move(db, game.id, user.id, move("e7", "e5"))


def test_the_clients_fen_after_is_ignored(db, user):
    """The stored position is authoritative — a client claiming otherwise
    cannot talk the server into a different board."""
    game = create_game(db, user.id)

    game = save_move(db, game.id, user.id, move("e2", "e4", fen_after="8/8/8/8/8/8/8/K6k w - - 0 1"))

    assert "KQkq" in game.fen
    assert game.move_history[0]["fen_after"] == game.fen


def test_promotion_defaults_to_a_queen(db, user):
    """The client promotes to a queen without sending a promotion field."""
    game = create_game(db, user.id)
    game.fen = "8/P6k/8/8/8/8/8/K7 w - - 0 1"
    db.commit()

    game = save_move(db, game.id, user.id, move("a7", "a8"))

    assert game.move_history[0]["promotion"] == "q"
    assert game.fen.startswith("Q7/7k")


def test_move_is_rejected_for_someone_elses_game(db, user):
    """Ownership is enforced in the same query that loads the row."""
    import uuid

    game = create_game(db, user.id)

    assert save_move(db, game.id, uuid.uuid4(), move("e2", "e4")) is None


def test_undo_parks_the_move_for_redo(db, user):
    game = create_game(db, user.id)
    save_move(db, game.id, user.id, move("e2", "e4"))
    save_move(db, game.id, user.id, move("e7", "e5"))

    game = undo_move(db, game.id, user.id)

    assert uci(game) == ["e2e4"]
    assert [m["from_square"] + m["to_square"] for m in game.undone_moves] == ["e7e5"]


def test_undo_to_the_start_restores_the_opening_position(db, user):
    game = create_game(db, user.id)
    save_move(db, game.id, user.id, move("e2", "e4"))

    game = undo_move(db, game.id, user.id)

    assert game.move_history == []
    assert game.fen == STARTING_FEN


def test_undone_moves_stay_in_play_order(db, user):
    """Undo pops from the end but pushes to the front, so a redo replays them
    in the order they were originally played."""
    game = create_game(db, user.id)
    save_move(db, game.id, user.id, move("e2", "e4"))
    save_move(db, game.id, user.id, move("e7", "e5"))

    undo_move(db, game.id, user.id)
    game = undo_move(db, game.id, user.id)

    assert [m["from_square"] + m["to_square"] for m in game.undone_moves] == ["e2e4", "e7e5"]


def test_redo_replays_the_oldest_undone_move(db, user):
    game = create_game(db, user.id)
    save_move(db, game.id, user.id, move("e2", "e4"))
    save_move(db, game.id, user.id, move("e7", "e5"))
    undo_move(db, game.id, user.id)
    undo_move(db, game.id, user.id)

    game = redo_move(db, game.id, user.id)

    assert uci(game) == ["e2e4"]
    assert [m["from_square"] + m["to_square"] for m in game.undone_moves] == ["e7e5"]


def test_redo_with_nothing_to_replay_returns_none(db, user):
    game = create_game(db, user.id)

    assert redo_move(db, game.id, user.id) is None


def test_playing_on_discards_the_undone_line(db, user):
    """Branching away from a taken-back move drops the redo path, the same way
    an editor drops its redo stack once you type."""
    game = create_game(db, user.id)
    save_move(db, game.id, user.id, move("e2", "e4"))
    undo_move(db, game.id, user.id)

    game = save_move(db, game.id, user.id, move("d2", "d4"))

    assert uci(game) == ["d2d4"]
    assert game.undone_moves == []


def test_a_new_game_starts_at_the_chosen_strength(db, user):
    game = create_game(db, user.id, "grandmaster")

    assert game.difficulty == "grandmaster"
    assert game.undone_moves == []


def test_difficulty_defaults_to_club(db, user):
    assert create_game(db, user.id).difficulty == "club"


def test_difficulty_survives_an_update(db, user):
    """It is fixed for the whole game, so nothing update_game touches moves it."""
    game = create_game(db, user.id, "novice")

    game = update_game(db, game.id, user.id, status="completed")

    assert game.difficulty == "novice"
