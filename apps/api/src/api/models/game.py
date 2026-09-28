from sqlalchemy import Column, String, DateTime, ForeignKey, JSON
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
import uuid
from api.core.database import Base

class Game(Base):
  __tablename__ = "games"

  id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
  user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
  fen = Column(String, nullable=False)
  move_history = Column(JSON, default=list)  # full move history as list of dicts
  # Moves taken back, oldest first, waiting to be replayed. Kept on the row so
  # a redo survives a reload; playing a new move clears it.
  undone_moves = Column(JSON, default=list, server_default="[]")
  status = Column(String, default="active")  # active, completed, abandoned
  # Fixed at creation; see api.services.chess.DIFFICULTY_LEVELS for the ladder.
  difficulty = Column(String, nullable=False, server_default="club")
  created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
  updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

  user = relationship("User", back_populates="games")
  messages = relationship("Message", back_populates="game")