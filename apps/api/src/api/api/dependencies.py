from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from api.core.database import get_db
from api.utils.auth import decode_token
from api.models.user import User

bearer = HTTPBearer()

def get_current_user(
  credentials: HTTPAuthorizationCredentials = Depends(bearer),
  db: Session = Depends(get_db)
) -> User:
  token = credentials.credentials
  payload = decode_token(token)

  if not payload:
    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")

  user = db.query(User).filter(User.email == payload.get("sub")).first()

  if not user or not user.is_active:
    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")

  return user