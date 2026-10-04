from api.utils.auth import create_access_token


def _headers(email: str) -> dict[str, str]:
    token = create_access_token({"sub": email})
    return {"Authorization": f"Bearer {token}"}


def test_user_can_submit_message_and_admin_can_read_it(client, db, user):
    response = client.post(
        "/api/v1/support/messages",
        headers=_headers(user.email),
        json={"subject": "Game help", "message": "I need help with my game."},
    )

    assert response.status_code == 201

    inbox = client.get("/api/v1/admin/support-messages", headers=_headers(user.email))
    assert inbox.status_code == 403

    from api.models.user import UserRole

    user.role = UserRole.admin
    db.commit()
    inbox = client.get("/api/v1/admin/support-messages", headers=_headers(user.email))

    assert inbox.status_code == 200
    body = inbox.json()
    assert body["total"] == 1
    assert body["messages"][0]["subject"] == "Game help"
    assert body["messages"][0]["message"] == "I need help with my game."
    assert body["messages"][0]["user"]["email"] == user.email


def test_support_message_requires_authentication(client):
    assert client.post(
        "/api/v1/support/messages",
        json={"subject": "Help", "message": "Help"},
    ).status_code == 401


def test_support_message_rejects_blank_content(client, user):
    response = client.post(
        "/api/v1/support/messages",
        headers=_headers(user.email),
        json={"subject": "Help", "message": "   "},
    )

    assert response.status_code == 422


def test_support_message_rejects_blank_subject(client, user):
    response = client.post(
        "/api/v1/support/messages",
        headers=_headers(user.email),
        json={"subject": "   ", "message": "I need help."},
    )

    assert response.status_code == 422