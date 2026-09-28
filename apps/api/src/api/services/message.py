from sqlalchemy.orm import Session

from api.models.message import Message


def save_chat_message(db: Session, game_id: str, role: str, content: str) -> None:
    db.add(Message(game_id=game_id, role=role, content=content))
    db.commit()