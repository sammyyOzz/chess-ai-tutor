from datetime import datetime, timezone

from api.models.message import Message
from api.models.user import User
from api.services.game import create_game
from api.utils.auth import create_access_token


def auth(user):
    token = create_access_token({"sub": user.email})
    return {"Authorization": f"Bearer {token}"}


def test_game_messages_are_returned_in_creation_order(db, client, user):
    game = create_game(db, user.id)
    first_created = datetime(2026, 1, 1, tzinfo=timezone.utc)
    second_created = datetime(2026, 1, 2, tzinfo=timezone.utc)
    db.add_all([
        Message(game_id=game.id, role="user", content="First", created_at=first_created),
        Message(game_id=game.id, role="assistant", content="Second", created_at=second_created),
    ])
    db.commit()

    response = client.get(
        f"/api/v1/games/{game.id}/messages",
        headers=auth(user),
    )

    assert response.status_code == 200
    assert response.json() == [
        {"role": "user", "content": "First"},
        {"role": "assistant", "content": "Second"},
    ]


def test_game_messages_are_not_visible_to_another_user(db, client, user):
    game = create_game(db, user.id)
    another_user = User(email="another@example.com", username="another")
    db.add(another_user)
    db.commit()

    response = client.get(
        f"/api/v1/games/{game.id}/messages",
        headers=auth(another_user),
    )

    assert response.status_code == 404
    assert response.json()["detail"] == "Game not found"