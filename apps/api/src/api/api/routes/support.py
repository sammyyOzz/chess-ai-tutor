from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from api.api.dependencies import get_current_user
from api.core.database import get_db
from api.models.support_message import SupportMessage
from api.models.user import User

support_router = APIRouter(prefix="/support", tags=["support"])


class SupportMessageRequest(BaseModel):
  subject: str = Field(min_length=1, max_length=160)
  message: str = Field(min_length=1, max_length=4000)


@support_router.post("/messages", status_code=201)
def create_support_message(
  body: SupportMessageRequest,
  db: Session = Depends(get_db),
  current_user: User = Depends(get_current_user),
):
  subject = body.subject.strip()
  message = body.message.strip()
  if not subject:
    raise HTTPException(status_code=422, detail="Subject cannot be empty")
  if not message:
    raise HTTPException(status_code=422, detail="Message cannot be empty")

  support_message = SupportMessage(user_id=current_user.id, subject=subject, message=message)
  db.add(support_message)
  db.commit()
  db.refresh(support_message)
  return {"id": str(support_message.id), "created_at": support_message.created_at.isoformat()}