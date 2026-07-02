from sqlalchemy import Column, String, DateTime, Boolean, Enum
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
import uuid
import enum
from api.core.database import Base

class UserRole(enum.Enum):
  user = "user"
  admin = "admin"

class User(Base):
  __tablename__ = "users"

  id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
  email = Column(String, unique=True, nullable=False, index=True)
  username = Column(String, unique=True, nullable=False)
  hashed_password = Column(String, nullable=False)
  role = Column(Enum(UserRole), nullable=False, default=UserRole.user)
  is_active = Column(Boolean, default=True)
  created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

  games = relationship("Game", back_populates="user")
