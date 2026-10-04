import hashlib
from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qs, urlparse

from api.models.password_reset_token import PasswordResetToken
from api.models.user import User
from api.utils.auth import hash_password, verify_password


GENERIC_RESPONSE = {
    "message": "If an account exists, we've sent a password reset link."
}


def _allow_request(monkeypatch):
    from api.api.routes import auth as auth_route

    monkeypatch.setattr(auth_route, "_password_reset_rate_limited", lambda *_: False)
    queued = []
    monkeypatch.setattr(
        auth_route.send_password_reset_email,
        "delay",
        lambda *args: queued.append(args),
    )
    return queued


def test_forgot_password_is_generic_and_only_stores_a_token_hash(client, user, db, monkeypatch):
    queued = _allow_request(monkeypatch)

    response = client.post(
        "/api/v1/auth/forgot-password", json={"email": user.email}
    )

    assert response.status_code == 200
    assert response.json() == GENERIC_RESPONSE
    assert len(queued) == 1
    assert queued[0][0] == user.email
    raw_token = parse_qs(urlparse(queued[0][1]).query)["token"][0]
    reset_token = db.query(PasswordResetToken).one()
    assert reset_token.token_hash == hashlib.sha256(raw_token.encode()).hexdigest()
    assert raw_token not in reset_token.token_hash
    assert reset_token.expires_at - datetime.now(timezone.utc).replace(tzinfo=None) <= timedelta(minutes=45)


def test_unknown_and_google_only_accounts_get_same_response(client, db, monkeypatch):
    queued = _allow_request(monkeypatch)
    db.add(User(email="google@example.com", username="google-player", google_sub="google-id"))
    db.commit()

    unknown = client.post(
        "/api/v1/auth/forgot-password", json={"email": "nobody@example.com"}
    )
    google_only = client.post(
        "/api/v1/auth/forgot-password", json={"email": "google@example.com"}
    )

    assert unknown.status_code == google_only.status_code == 200
    assert unknown.json() == google_only.json() == GENERIC_RESPONSE
    assert queued == []


def test_reset_changes_password_and_invalidates_other_tokens(client, user, db):
    session_token = client.post(
        "/api/v1/auth/login",
        json={"email": user.email, "password": "test-password"},
    ).json()["access_token"]
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    raw_token = "current-reset-token"
    other_token = "other-reset-token"
    reset_token = PasswordResetToken(
        user_id=user.id,
        token_hash=hashlib.sha256(raw_token.encode()).hexdigest(),
        expires_at=now + timedelta(minutes=20),
    )
    other = PasswordResetToken(
        user_id=user.id,
        token_hash=hashlib.sha256(other_token.encode()).hexdigest(),
        expires_at=now + timedelta(minutes=20),
    )
    db.add_all([reset_token, other])
    db.commit()

    response = client.post(
        "/api/v1/auth/reset-password",
        json={"token": raw_token, "new_password": "new-secure-password"},
    )

    assert response.status_code == 200
    db.refresh(user)
    db.refresh(reset_token)
    db.refresh(other)
    assert verify_password("new-secure-password", user.hashed_password)
    assert reset_token.used_at is not None
    assert other.used_at is not None
    assert client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {session_token}"},
    ).status_code == 401

    replay = client.post(
        "/api/v1/auth/reset-password",
        json={"token": raw_token, "new_password": "another-password"},
    )
    invalidated = client.post(
        "/api/v1/auth/reset-password",
        json={"token": other_token, "new_password": "another-password"},
    )
    assert replay.status_code == invalidated.status_code == 400


def test_reset_rejects_expired_tokens(client, user, db):
    raw_token = "expired-reset-token"
    db.add(
        PasswordResetToken(
            user_id=user.id,
            token_hash=hashlib.sha256(raw_token.encode()).hexdigest(),
            expires_at=datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(minutes=1),
        )
    )
    db.commit()

    response = client.post(
        "/api/v1/auth/reset-password",
        json={"token": raw_token, "new_password": "new-secure-password"},
    )

    assert response.status_code == 400
    assert "invalid or has expired" in response.json()["detail"]


def test_reset_uses_signup_password_length_rules(client):
    response = client.post(
        "/api/v1/auth/reset-password",
        json={"token": "token", "new_password": "short"},
    )

    assert response.status_code == 422


def test_forgot_password_rate_limit_counts_email_and_ip(monkeypatch):
    from api.api.routes import auth as auth_route

    call = []

    def eval_script(*args):
        call.append(args)
        return 1

    monkeypatch.setattr(auth_route.redis_client, "eval", eval_script)

    assert auth_route._password_reset_rate_limited("player@example.com", "192.0.2.5")
    assert call[0][1] == 2
    assert call[0][2].startswith("password-reset:email:")
    assert call[0][3].startswith("password-reset:ip:")
    assert call[0][4:] == (5, 20, 3600)


def test_password_reset_email_task_is_registered_with_worker():
    from api.tasks.celery import celery_app

    assert "api.tasks.email.send_password_reset_email" in celery_app.tasks


def test_password_reset_email_is_multipart(monkeypatch):
    from api.services import email as email_service

    sent = []

    class FakeSMTP:
        def __init__(self, host, port, timeout):
            assert host == email_service.config.SMTP_HOST
            assert port == email_service.config.SMTP_PORT
            assert timeout == 20

        def __enter__(self):
            return self

        def __exit__(self, *_):
            return None

        def starttls(self, context):
            assert context

        def login(self, username, password):
            assert username == email_service.config.SMTP_USERNAME
            assert password == email_service.config.SMTP_PASSWORD

        def send_message(self, message):
            sent.append(message)

    monkeypatch.setattr(email_service.smtplib, "SMTP", FakeSMTP)
    email_service.send_password_reset_email(
        "player@example.com", "https://thechesstutor.com/reset-password?token=secret"
    )

    assert len(sent) == 1
    assert sent[0].get_content_type() == "multipart/alternative"
    parts = {part.get_content_type() for part in sent[0].walk()}
    assert {"text/plain", "text/html"} <= parts
    html_part = next(part for part in sent[0].walk() if part.get_content_type() == "text/html")
    html_body = html_part.get_content()
    assert "background-color:#ffffff" in html_body
    assert "background-color:#0e111d" in html_body
    assert "Reset password" in html_body
    assert "https://thechesstutor.com/reset-password?token=secret" in html_body
    assert "{{ reset_url }}" not in html_body