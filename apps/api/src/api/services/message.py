from sqlalchemy.orm import Session

from api.models.message import Message


def get_game_messages(db: Session, game_id: str) -> list[Message]:
    return (
        db.query(Message)
        .filter(Message.game_id == game_id)
        .order_by(Message.created_at.asc(), Message.id.asc())
        .all()
    )


def save_chat_message(db: Session, game_id: str, role: str, content: str) -> None:
    db.add(Message(game_id=game_id, role=role, content=content))
    db.commit()