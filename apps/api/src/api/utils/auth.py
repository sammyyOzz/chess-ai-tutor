from jose import JWTError, jwt
from datetime import datetime, timedelta, timezone
from api.core.config import config
import bcrypt


def hash_password(password: str) -> str:
  return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()

def verify_password(plain: str, hashed: str) -> bool:
  return bcrypt.checkpw(plain.encode(), hashed.encode())

def create_access_token(data: dict, expires_minutes: int = 60) -> str:
  payload = data.copy()
  payload["exp"] = datetime.now(timezone.utc) + timedelta(minutes=expires_minutes)
  return jwt.encode(payload, config.JWT_SECRET, algorithm="HS256")

def decode_token(token: str) -> dict:
  try:
    return jwt.decode(token, config.JWT_SECRET, algorithms=["HS256"])
  except JWTError:
    return None