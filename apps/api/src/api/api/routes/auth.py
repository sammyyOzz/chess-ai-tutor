import hashlib
import re
import secrets
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session
from pydantic import BaseModel, EmailStr, Field
from api.core.config import config
from api.core.database import get_db
from api.core.logging import get_logger
from api.core.redis import redis_client
from api.models.password_reset_token import PasswordResetToken
from api.models.user import User
from api.tasks.email import send_password_reset_email
from api.utils.auth import (
  create_access_token,
  hash_password,
  verify_google_id_token,
  verify_password,
)
from api.api.dependencies import get_current_user

logger = get_logger(__name__)


class RegisterRequest(BaseModel):
  email: EmailStr
  username: str = Field(min_length=3, max_length=32)
  password: str = Field(min_length=8, max_length=128)

class LoginRequest(BaseModel):
  email: EmailStr
  password: str

class GoogleSignInRequest(BaseModel):
  # The ID token Google Identity Services hands the browser.
  credential: str


class ForgotPasswordRequest(BaseModel):
  email: EmailStr


class ResetPasswordRequest(BaseModel):
  token: str = Field(min_length=1, max_length=256)
  new_password: str = Field(min_length=8, max_length=128)


class UserResponse(BaseModel):
  """The only user fields that ever leave the API.

  Serialising the ORM object directly leaked `hashed_password` to the browser.
  """
  id: str
  email: EmailStr
  username: str
  role: str
  # The plan in force right now, not the column: an admin, or a pro account
  # whose paid period has run out, are both different from `user.plan`.
  plan: str
  created_at: datetime

  @classmethod
  def from_user(cls, user: User) -> "UserResponse":
    return cls(
      id=str(user.id),
      email=user.email,
      username=user.username,
      role=user.role.value,
      plan="pro" if user.has_pro else "free",
      created_at=user.created_at,
    )


class AuthResponse(BaseModel):
  access_token: str
  token_type: str = "bearer"
  user: UserResponse


class MeResponse(BaseModel):
  user: UserResponse


auth_router = APIRouter(prefix="/auth", tags=["auth"])

_RESET_REQUEST_LIMIT_SCRIPT = """
local email_count = redis.call('INCR', KEYS[1])
if email_count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[3]) end
local ip_count = redis.call('INCR', KEYS[2])
if ip_count == 1 then redis.call('EXPIRE', KEYS[2], ARGV[3]) end
if email_count > tonumber(ARGV[1]) or ip_count > tonumber(ARGV[2]) then
  return 1
end
return 0
"""
RESET_REQUEST_RESPONSE = {
  "message": "If an account exists, we've sent a password reset link."
}


def _password_reset_rate_limited(email: str, client_ip: str) -> bool:
  email_key = hashlib.sha256(email.encode()).hexdigest()
  ip_key = hashlib.sha256(client_ip.encode()).hexdigest()
  try:
    limited = redis_client.eval(
      _RESET_REQUEST_LIMIT_SCRIPT,
      2,
      f"password-reset:email:{email_key}",
      f"password-reset:ip:{ip_key}",
      5,
      20,
      3600,
    )
  except Exception:
    # Fail closed: if the limiter is unavailable, do not send unmetered mail.
    logger.exception("Password reset rate limiter unavailable")
    return True
  return bool(limited)


@auth_router.post("/register", response_model=AuthResponse)
def register(body: RegisterRequest, db: Session = Depends(get_db)):
  email = body.email.lower()
  username = body.username.strip()

  if db.query(User).filter(User.email == email).first():
    raise HTTPException(status_code=400, detail="Email already registered")
  if db.query(User).filter(User.username == username).first():
    raise HTTPException(status_code=400, detail="Username already taken")

  user = User(
    email=email,
    username=username,
    hashed_password=hash_password(body.password)
  )
  db.add(user)
  db.commit()
  db.refresh(user)

  token = create_access_token({"sub": user.email, "auth_version": user.auth_version})
  return AuthResponse(access_token=token, user=UserResponse.from_user(user))


@auth_router.post("/login", response_model=AuthResponse)
def login(body: LoginRequest, db: Session = Depends(get_db)):
  user = db.query(User).filter(User.email == body.email.lower()).first()

  # A Google-only account has no hash to check against, and passing None to
  # bcrypt would raise rather than reject.
  if not user or not user.hashed_password or not verify_password(body.password, user.hashed_password):
    raise HTTPException(status_code=401, detail="Invalid credentials")

  if not user.is_active:
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is disabled")

  token = create_access_token({"sub": user.email, "auth_version": user.auth_version})
  return AuthResponse(access_token=token, user=UserResponse.from_user(user))


@auth_router.post("/forgot-password", response_model=dict[str, str])
def forgot_password(
  body: ForgotPasswordRequest,
  request: Request,
  db: Session = Depends(get_db),
):
  email = str(body.email).lower()
  client_ip = request.client.host if request.client else "unknown"
  if _password_reset_rate_limited(email, client_ip):
    return RESET_REQUEST_RESPONSE

  user = db.query(User).filter(User.email == email).first()
  if not user or not user.hashed_password:
    return RESET_REQUEST_RESPONSE

  raw_token = secrets.token_urlsafe(32)
  now = datetime.now(timezone.utc).replace(tzinfo=None)
  reset_token = PasswordResetToken(
    user_id=user.id,
    token_hash=hashlib.sha256(raw_token.encode()).hexdigest(),
    expires_at=now + timedelta(minutes=45),
  )
  db.add(reset_token)
  db.commit()

  site_url = (config.VITE_SITE_URL or "http://localhost:5173").rstrip("/")
  reset_url = f"{site_url}/reset-password?{urlencode({'token': raw_token})}"
  try:
    send_password_reset_email.delay(user.email, reset_url)
  except Exception:
    # Keep the response indistinguishable for existing and unknown accounts.
    logger.exception("Could not queue password reset email")

  return RESET_REQUEST_RESPONSE


@auth_router.post("/reset-password", response_model=dict[str, str])
def reset_password(body: ResetPasswordRequest, db: Session = Depends(get_db)):
  token_hash = hashlib.sha256(body.token.encode()).hexdigest()
  now = datetime.now(timezone.utc).replace(tzinfo=None)
  reset_token = (
    db.query(PasswordResetToken)
    .filter(
      PasswordResetToken.token_hash == token_hash,
      PasswordResetToken.used_at.is_(None),
      PasswordResetToken.expires_at > now,
    )
    .with_for_update()
    .first()
  )
  if not reset_token:
    raise HTTPException(
      status_code=status.HTTP_400_BAD_REQUEST,
      detail="This reset link is invalid or has expired. Request a new one.",
    )

  user = db.query(User).filter(User.id == reset_token.user_id).first()
  if not user:
    raise HTTPException(
      status_code=status.HTTP_400_BAD_REQUEST,
      detail="This reset link is invalid or has expired. Request a new one.",
    )

  user.hashed_password = hash_password(body.new_password)
  user.auth_version += 1
  reset_token.used_at = now
  db.query(PasswordResetToken).filter(
    PasswordResetToken.user_id == user.id,
    PasswordResetToken.used_at.is_(None),
    PasswordResetToken.id != reset_token.id,
  ).update({PasswordResetToken.used_at: now}, synchronize_session=False)
  db.commit()
  return {"message": "Your password has been reset. You can now sign in."}


@auth_router.get("/me", response_model=MeResponse)
def get_me(current_user: User = Depends(get_current_user)):
  return MeResponse(user=UserResponse.from_user(current_user))


def _available_username(db: Session, email: str) -> str:
  """A free username for a brand new Google account.

  Google gives us no username of its own, and the column is unique, so the
  email's local part is the starting point and a counter settles collisions.
  """
  base = re.sub(r"[^a-z0-9_-]", "", email.split("@")[0].lower())[:24]
  if len(base) < 3:
    base = "player"

  candidate, suffix = base, 1
  while db.query(User).filter(User.username == candidate).first():
    suffix += 1
    candidate = f"{base}-{suffix}"
  return candidate


@auth_router.post("/google", response_model=AuthResponse)
def google_sign_in(body: GoogleSignInRequest, db: Session = Depends(get_db)):
  if not config.GOOGLE_CLIENT_ID:
    raise HTTPException(
      status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
      detail="Google sign-in is not configured",
    )

  claims = verify_google_id_token(body.credential)
  if not claims:
    raise HTTPException(status_code=401, detail="Invalid Google credential")

  # Accounts are matched by email below, so an unverified address would let
  # anyone who can claim it at Google walk into the matching account here.
  if not claims.get("email_verified"):
    raise HTTPException(status_code=401, detail="Your Google email is not verified")

  email = claims["email"].lower()
  google_sub = claims["sub"]

  # `sub` first: it is Google's stable id and survives the user changing the
  # email on their Google account.
  user = db.query(User).filter(User.google_sub == google_sub).first()
  if not user:
    user = db.query(User).filter(User.email == email).first()

  if user and not user.is_active:
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is disabled")

  if user:
    # An account already registered with a password: link it rather than
    # creating a second one, so the player keeps their games. Their password
    # keeps working too.
    user.google_sub = google_sub
  else:
    user = User(
      email=email,
      username=_available_username(db, email),
      google_sub=google_sub,
    )
    db.add(user)

  db.commit()
  db.refresh(user)

  token = create_access_token({"sub": user.email, "auth_version": user.auth_version})
  return AuthResponse(access_token=token, user=UserResponse.from_user(user))
