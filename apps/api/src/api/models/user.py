from sqlalchemy import Column, String, DateTime, Boolean, Enum, Integer
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
import uuid
import enum
from api.core.database import Base

class UserRole(enum.Enum):
  user = "user"
  admin = "admin"

class Plan(enum.Enum):
  free = "free"
  pro = "pro"

class PlanInterval(enum.Enum):
  monthly = "monthly"
  quarterly = "quarterly"

class User(Base):
  __tablename__ = "users"

  id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
  email = Column(String, unique=True, nullable=False, index=True)
  username = Column(String, unique=True, nullable=False)
  # Nullable: an account created through Google sign-in has no password.
  hashed_password = Column(String, nullable=True)
  # Google's stable per-account id. Nullable for password-only accounts, and
  # set on an existing account the first time its owner signs in with Google.
  google_sub = Column(String, unique=True, nullable=True, index=True)
  role = Column(Enum(UserRole), nullable=False, default=UserRole.user)
  is_active = Column(Boolean, default=True)
  auth_version = Column(Integer, nullable=False, default=0, server_default="0")
  created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

  # ---- Billing -----------------------------------------------------------
  # What the account is entitled to. `plan` is the paid-for tier; whether it is
  # still in force is `has_pro`, which also checks the expiry, so a lapsed
  # subscription needs no scheduled job to downgrade it.
  plan = Column(Enum(Plan), nullable=False, default=Plan.free, server_default="free")
  plan_interval = Column(Enum(PlanInterval), nullable=True)
  # End of the period already paid for. Pro access lasts until this moment even
  # after the subscription is cancelled, which is what the customer paid for.
  plan_expires_at = Column(DateTime, nullable=True)
  # Set when the player cancels: they keep pro until plan_expires_at, and
  # nothing renews. Cleared if they resubscribe.
  plan_cancelled_at = Column(DateTime, nullable=True)

  # Paystack's own identifiers, needed to charge and to cancel. The email token
  # is half of the credential Paystack requires to disable a subscription.
  paystack_customer_code = Column(String, nullable=True, index=True)
  paystack_subscription_code = Column(String, nullable=True, index=True)
  paystack_email_token = Column(String, nullable=True)

  games = relationship("Game", back_populates="user")

  @property
  def is_admin(self) -> bool:
    return self.role == UserRole.admin

  @property
  def has_pro(self) -> bool:
    """Whether pro features are on right now.

    Admins always have them. For everyone else the plan has to be pro *and*
    the paid period still running — expiry is checked here rather than by a
    cron job, so a lapsed account downgrades itself on its next request.
    """
    if self.is_admin:
      return True
    if self.plan != Plan.pro:
      return False
    if self.plan_expires_at is None:
      return False
    return self.plan_expires_at > datetime.now(timezone.utc).replace(tzinfo=None)
