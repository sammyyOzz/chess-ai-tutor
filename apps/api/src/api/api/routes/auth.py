from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from pydantic import BaseModel, EmailStr
from api.core.database import get_db
from api.models.user import User
from api.utils.auth import hash_password, verify_password, create_access_token


class RegisterRequest(BaseModel):
  email: EmailStr
  username: str
  password: str

class LoginRequest(BaseModel):
  email: EmailStr
  password: str


auth_router = APIRouter(prefix="/auth", tags=["auth"])


@auth_router.post("/register")
def register(body: RegisterRequest, db: Session = Depends(get_db)):
  if db.query(User).filter(User.email == body.email).first():
    raise HTTPException(status_code=400, detail="Email already registered")
  if db.query(User).filter(User.username == body.username).first():
    raise HTTPException(status_code=400, detail="Username already taken")

  user = User(
    email=body.email,
    username=body.username,
    hashed_password=hash_password(body.password)
  )
  db.add(user)
  db.commit()
  db.refresh(user)

  token = create_access_token({"sub": user.email})
  return {"access_token": token, "token_type": "bearer"}

@auth_router.post("/login")
def login(body: LoginRequest, db: Session = Depends(get_db)):
  user = db.query(User).filter(User.email == body.email).first()

  if not user or not verify_password(body.password, user.hashed_password):
    raise HTTPException(status_code=401, detail="Invalid credentials")

  token = create_access_token({"sub": user.email})
  return {"access_token": token, "token_type": "bearer"}