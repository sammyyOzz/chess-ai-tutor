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
  if payload.get("auth_version", 0) != user.auth_version:
    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")

  return user

def get_current_admin(current_user: User = Depends(get_current_user)) -> User:
  """The signed-in user, but only if they are an admin.

  403 rather than 401: the token is valid, the account simply is not allowed
  here. The admin app relies on the distinction — a 401 sends it back to the
  login page, while this tells the operator their own account is the problem.
  """
  if not current_user.is_admin:
    raise HTTPException(
      status_code=status.HTTP_403_FORBIDDEN,
      detail="This account is not an admin.",
    )
  return current_user
