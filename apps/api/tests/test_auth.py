"""The auth flow: register, login, and who the bearer token gets you."""
from api.utils.auth import create_access_token, hash_password, verify_password


CREDENTIALS = {
    "email": "player@example.com",
    "username": "player",
    "password": "test-password",
}


def register(client, **overrides):
    return client.post("/api/v1/auth/register", json={**CREDENTIALS, **overrides})


def test_register_returns_a_token_and_the_user(client):
    response = register(client)

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["access_token"]
    assert body["user"]["email"] == "player@example.com"


def test_register_never_returns_the_password_hash(client):
    """Serialising the ORM object directly used to leak hashed_password."""
    body = register(client).json()

    assert "hashed_password" not in body["user"]
    assert "password" not in body["user"]


def test_email_is_stored_lowercase(client):
    body = register(client, email="Player@Example.COM").json()

    assert body["user"]["email"] == "player@example.com"


def test_duplicate_email_is_rejected(client):
    register(client)

    response = register(client, username="someone-else")

    assert response.status_code == 400
    assert response.json()["detail"] == "Email already registered"


def test_duplicate_username_is_rejected(client):
    register(client)

    response = register(client, email="other@example.com")

    assert response.status_code == 400
    assert response.json()["detail"] == "Username already taken"


def test_a_short_password_is_rejected(client):
    assert register(client, password="short").status_code == 422


def test_login_with_the_right_password_returns_a_token(client):
    register(client)

    response = client.post(
        "/api/v1/auth/login",
        json={"email": CREDENTIALS["email"], "password": CREDENTIALS["password"]},
    )

    assert response.status_code == 200
    assert response.json()["access_token"]


def test_login_with_the_wrong_password_is_rejected(client):
    register(client)

    response = client.post(
        "/api/v1/auth/login",
        json={"email": CREDENTIALS["email"], "password": "not-the-password"},
    )

    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid credentials"


def test_login_for_an_unknown_account_is_rejected(client):
    response = client.post(
        "/api/v1/auth/login",
        json={"email": "nobody@example.com", "password": "test-password"},
    )

    assert response.status_code == 401


def test_me_returns_the_signed_in_user(client):
    token = register(client).json()["access_token"]

    response = client.get(
        "/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"}
    )

    assert response.status_code == 200
    assert response.json()["user"]["username"] == "player"


def test_me_without_a_token_is_refused(client):
    assert client.get("/api/v1/auth/me").status_code == 401


def test_me_with_a_garbage_token_is_refused(client):
    response = client.get(
        "/api/v1/auth/me", headers={"Authorization": "Bearer not-a-jwt"}
    )

    assert response.status_code == 401


def test_me_with_an_expired_token_is_refused(client):
    register(client)
    expired = create_access_token({"sub": CREDENTIALS["email"]}, expires_minutes=-1)

    response = client.get(
        "/api/v1/auth/me", headers={"Authorization": f"Bearer {expired}"}
    )

    assert response.status_code == 401


def test_a_token_for_a_deleted_account_is_refused(client):
    """The token still verifies; the user behind it no longer exists."""
    token = create_access_token({"sub": "ghost@example.com"})

    response = client.get(
        "/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"}
    )

    assert response.status_code == 401


def test_password_hashing_round_trip():
    hashed = hash_password("test-password")

    assert hashed != "test-password"
    assert verify_password("test-password", hashed)
    assert not verify_password("wrong", hashed)
