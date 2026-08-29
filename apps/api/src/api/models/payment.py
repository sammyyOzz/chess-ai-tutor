from sqlalchemy import Column, String, DateTime, ForeignKey, Integer, JSON
from sqlalchemy.dialects.postgresql import UUID
from datetime import datetime, timezone
import uuid
from api.core.database import Base


class Payment(Base):
  """One Paystack transaction.

  Kept for two reasons: an audit trail of what an account actually paid, and
  webhook idempotency — Paystack retries an event until it gets a 200, and the
  unique `reference` is what stops a retry granting a second month.
  """
  __tablename__ = "payments"

  id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
  user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
  # Paystack's transaction reference. Unique, so a replayed webhook conflicts
  # instead of crediting the account twice.
  reference = Column(String, nullable=False, unique=True, index=True)
  # Smallest currency unit, as Paystack reports it (cents for USD, kobo for NGN).
  amount = Column(Integer, nullable=False)
  currency = Column(String, nullable=False)
  # monthly | quarterly — which plan this payment bought.
  interval = Column(String, nullable=True)
  # success | failed. Paystack has more states, but only these two change what
  # the account can do.
  status = Column(String, nullable=False)
  # The raw event, so a disputed charge can be reconstructed without going back
  # to the Paystack dashboard.
  raw_event = Column(JSON, nullable=True)
  created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
