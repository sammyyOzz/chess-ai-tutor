import re

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from pydantic import BaseModel, EmailStr, Field
from datetime import datetime
from api.core.config import config
from api.core.database import get_db
from api.models.user import User
from api.utils.auth import (
  create_access_token,
  hash_password,
  verify_google_id_token,
  verify_password,
)
from api.api.dependencies import get_current_user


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

  token = create_access_token({"sub": user.email})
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

  token = create_access_token({"sub": user.email})
  return AuthResponse(access_token=token, user=UserResponse.from_user(user))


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

  token = create_access_token({"sub": user.email})
  return AuthResponse(access_token=token, user=UserResponse.from_user(user))
