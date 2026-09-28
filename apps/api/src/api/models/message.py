from sqlalchemy import Column, String, DateTime, ForeignKey, JSON
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
import uuid
from api.core.database import Base

class Message(Base):
  __tablename__ = "messages"

  id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
  game_id = Column(UUID(as_uuid=True), ForeignKey("games.id"), nullable=False)
  role = Column(String, nullable=False)
  content = Column(String, nullable=False)
  created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
  updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

  game = relationship("Game", back_populates="messages")