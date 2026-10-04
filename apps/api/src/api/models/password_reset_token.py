import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, ForeignKey, String
from sqlalchemy.dialects.postgresql import UUID

from api.core.database import Base


class PasswordResetToken(Base):
  __tablename__ = "password_reset_tokens"

  id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
  user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
  token_hash = Column(String(64), nullable=False, unique=True)
  expires_at = Column(DateTime, nullable=False)
  used_at = Column(DateTime, nullable=True)
  created_at = Column(DateTime, nullable=False, default=lambda: datetime.now(timezone.utc))