from jose import JWTError, jwt
from datetime import datetime, timedelta, timezone
from google.auth.exceptions import GoogleAuthError, TransportError
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token
from api.core.config import config
import bcrypt


def hash_password(password: str) -> str:
  return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()

def verify_password(plain: str, hashed: str) -> bool:
  return bcrypt.checkpw(plain.encode(), hashed.encode())

def create_access_token(data: dict, expires_minutes: int | None = None) -> str:
  payload = data.copy()
  minutes = config.JWT_EXPIRE_MINUTES if expires_minutes is None else expires_minutes
  payload["exp"] = datetime.now(timezone.utc) + timedelta(minutes=minutes)
  return jwt.encode(payload, config.JWT_SECRET, algorithm="HS256")

def decode_token(token: str) -> dict:
  try:
    return jwt.decode(token, config.JWT_SECRET, algorithms=["HS256"])
  except JWTError:
    return None

def verify_google_id_token(credential: str) -> dict | None:
  """The claims inside a Google ID token, or None if it is not valid for us.

  Checks the signature against Google's published keys, the expiry, the issuer,
  and that the token was minted for our own client id — without that last check
  a Google token issued to any other app would be accepted here.
  """
  try:
    return id_token.verify_oauth2_token(
      credential, google_requests.Request(), config.GOOGLE_CLIENT_ID
    )
  except TransportError:
    # Google was unreachable. That is our problem, not a bad token, so let it
    # surface rather than telling the user their sign-in was invalid.
    raise
  except (ValueError, GoogleAuthError):
    return None
