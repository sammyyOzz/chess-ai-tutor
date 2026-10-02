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


# ---------------------------------------------------------------- google


def google_claims(**overrides):
    """What Google's verifier hands back for a valid ID token."""
    return {
        "sub": "google-account-1",
        "email": "player@example.com",
        "email_verified": True,
        **overrides,
    }


def sign_in_with_google(client, monkeypatch, claims=None):
    """Sign in without talking to Google.

    The route verifies the token through `verify_google_id_token`; stubbing that
    is the seam, so the tests cover our account matching rather than Google's
    signature checking.
    """
    from api.api.routes import auth as auth_route

    monkeypatch.setattr(
        auth_route, "verify_google_id_token",
        lambda credential: google_claims() if claims is None else claims,
    )
    return client.post("/api/v1/auth/google", json={"credential": "an-id-token"})


def test_google_sign_in_creates_an_account(client, monkeypatch):
    response = sign_in_with_google(client, monkeypatch)

    assert response.status_code == 200
    body = response.json()
    assert body["access_token"]
    assert body["user"]["email"] == "player@example.com"
    assert body["user"]["username"] == "player"


def test_google_sign_in_gets_into_the_existing_password_account(client, monkeypatch):
    """The whole point: same email, same account — not a second one."""
    registered = register(client).json()["user"]

    signed_in = sign_in_with_google(client, monkeypatch).json()["user"]

    assert signed_in["id"] == registered["id"]
    assert signed_in["username"] == "player"


def test_the_password_still_works_after_signing_in_with_google(client, monkeypatch):
    register(client)
    sign_in_with_google(client, monkeypatch)

    response = client.post(
        "/api/v1/auth/login",
        json={"email": CREDENTIALS["email"], "password": CREDENTIALS["password"]},
    )

    assert response.status_code == 200


def test_google_matches_an_existing_account_whatever_the_email_case(client, monkeypatch):
    registered = register(client).json()["user"]

    signed_in = sign_in_with_google(
        client, monkeypatch, claims=google_claims(email="Player@Example.COM")
    ).json()["user"]

    assert signed_in["id"] == registered["id"]


def test_signing_in_with_google_twice_reuses_the_account(client, monkeypatch):
    first = sign_in_with_google(client, monkeypatch).json()["user"]

    second = sign_in_with_google(client, monkeypatch).json()["user"]

    assert first["id"] == second["id"]


def test_google_matches_on_sub_after_the_google_email_changes(client, monkeypatch):
    """`sub` is the stable id, so a renamed Google account is still the same one."""
    first = sign_in_with_google(client, monkeypatch).json()["user"]

    second = sign_in_with_google(
        client, monkeypatch, claims=google_claims(email="renamed@example.com")
    ).json()["user"]

    assert second["id"] == first["id"]


def test_a_second_google_account_gets_its_own_username(client, monkeypatch):
    """Both local parts are "player", and usernames are unique."""
    sign_in_with_google(client, monkeypatch)

    body = sign_in_with_google(
        client, monkeypatch,
        claims=google_claims(sub="google-account-2", email="player@other.com"),
    ).json()

    assert body["user"]["username"] == "player-2"


def test_google_sign_in_with_an_unverified_email_is_rejected(client, monkeypatch):
    """Otherwise an unverified address is enough to take over the account."""
    register(client)

    response = sign_in_with_google(
        client, monkeypatch, claims=google_claims(email_verified=False)
    )

    assert response.status_code == 401


def test_google_sign_in_with_an_invalid_credential_is_rejected(client, monkeypatch):
    from api.api.routes import auth as auth_route

    monkeypatch.setattr(auth_route, "verify_google_id_token", lambda credential: None)

    response = client.post("/api/v1/auth/google", json={"credential": "not-a-token"})

    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid Google credential"


def test_google_sign_in_into_a_disabled_account_is_refused(client, db, monkeypatch):
    from api.models.user import User

    register(client)
    db.query(User).filter(User.email == CREDENTIALS["email"]).update({"is_active": False})
    db.commit()

    assert sign_in_with_google(client, monkeypatch).status_code == 403


def test_password_login_on_a_google_only_account_is_rejected(client, monkeypatch):
    """There is no hash to compare against — it must refuse, not raise."""
    sign_in_with_google(client, monkeypatch)

    response = client.post(
        "/api/v1/auth/login",
        json={"email": "player@example.com", "password": "any-password"},
    )

    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid credentials"


def test_me_works_for_a_google_account(client, monkeypatch):
    token = sign_in_with_google(client, monkeypatch).json()["access_token"]

    response = client.get(
        "/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"}
    )

    assert response.status_code == 200
    assert response.json()["user"]["email"] == "player@example.com"


def test_google_sign_in_says_so_when_it_is_not_configured(client, monkeypatch):
    """Without a client id there is nothing to verify the token against."""
    from api.core.config import config

    monkeypatch.setattr(config, "GOOGLE_CLIENT_ID", "")

    response = client.post("/api/v1/auth/google", json={"credential": "an-id-token"})

    assert response.status_code == 503
    assert response.json()["detail"] == "Google sign-in is not configured"
