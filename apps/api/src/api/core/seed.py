"""The admin account, created on startup.

Runs on every boot and does nothing if the account is already there. The
password is only ever set at creation, so changing it afterwards — which you
should — is not undone by the next restart.
"""
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from api.core.config import config
from api.core.logging import get_logger
from api.models.user import Plan, User, UserRole
from api.utils.auth import hash_password

logger = get_logger(__name__)


def seed_admin(db: Session) -> None:
  email = (config.ADMIN_EMAIL or "").strip().lower()
  if not email:
    return

  user = db.query(User).filter(User.email == email).first()

  if user:
    # An existing account is promoted but never has its password reset.
    if user.role != UserRole.admin:
      user.role = UserRole.admin
      db.commit()
      logger.info("Promoted %s to admin", email)
    return

  if config.ADMIN_PASSWORD == "password":
    logger.warning(
      "Seeding the admin account with the default password. "
      "Set ADMIN_PASSWORD in .env before this is reachable from the internet."
    )

  user = User(
    email=email,
    username=config.ADMIN_USERNAME,
    hashed_password=hash_password(config.ADMIN_PASSWORD),
    role=UserRole.admin,
    # Admins bypass every limit through User.has_pro, so the plan column is
    # only cosmetic here — left free so nothing reads as a paid subscription.
    plan=Plan.free,
  )
  db.add(user)

  try:
    db.commit()
  except IntegrityError:
    # Another worker booting at the same moment got there first.
    db.rollback()
    logger.info("Admin account already created by another process")
    return

  logger.info("Created admin account %s", email)
