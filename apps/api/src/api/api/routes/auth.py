from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from pydantic import BaseModel, EmailStr, Field
from datetime import datetime
from api.core.database import get_db
from api.models.user import User
from api.utils.auth import hash_password, verify_password, create_access_token
from api.api.dependencies import get_current_user


class RegisterRequest(BaseModel):
  email: EmailStr
  username: str = Field(min_length=3, max_length=32)
  password: str = Field(min_length=8, max_length=128)

class LoginRequest(BaseModel):
  email: EmailStr
  password: str


class UserResponse(BaseModel):
  """The only user fields that ever leave the API.

  Serialising the ORM object directly leaked `hashed_password` to the browser.
  """
  id: str
  email: EmailStr
  username: str
  role: str
  created_at: datetime

  @classmethod
  def from_user(cls, user: User) -> "UserResponse":
    return cls(
      id=str(user.id),
      email=user.email,
      username=user.username,
      role=user.role.value,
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

  if not user or not verify_password(body.password, user.hashed_password):
    raise HTTPException(status_code=401, detail="Invalid credentials")

  if not user.is_active:
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is disabled")

  token = create_access_token({"sub": user.email})
  return AuthResponse(access_token=token, user=UserResponse.from_user(user))


@auth_router.get("/me", response_model=MeResponse)
def get_me(current_user: User = Depends(get_current_user)):
  return MeResponse(user=UserResponse.from_user(current_user))
