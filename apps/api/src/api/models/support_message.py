import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, ForeignKey, Text
from sqlalchemy.dialects.postgresql import UUID

from api.core.database import Base


class SupportMessage(Base):
  __tablename__ = "support_messages"

  id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
  user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
  subject = Column(Text, nullable=False, default="")
  message = Column(Text, nullable=False)
  created_at = Column(DateTime, nullable=False, default=lambda: datetime.now(timezone.utc))