from api.core.logging import get_logger
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from api.api.models import TextChatRequest
from api.api.rate_limit import tutor_quota, voice_quota
from api.core.database import get_db
from api.models.user import User
from api.services.game import get_game
from api.services.message import save_chat_message
from api.agents.graph import run_agents_streaming
from api.agents.utils.transcribe import transcribe_audio

import json


logger = get_logger(__name__)


agent_router = APIRouter(prefix="/agent", tags=["agent"])


def format_sse_event(data: dict) -> str:
  """Format data as an SSE event."""
  return f"data: {json.dumps(data)}\n\n"


def require_own_game(db: Session, game_id: str, user: User) -> None:
  """The tutor keys its analysis cache by game_id, so an unchecked id would let
  one account read another's engine analysis."""
  try:
    game = get_game(db, game_id, user.id)
  except Exception:
    # A malformed uuid raises inside the driver rather than returning None.
    game = None

  if not game:
    raise HTTPException(status_code=404, detail="Game not found")


# =======================================================================
# AGENT ROUTES
# =======================================================================

@agent_router.post("/text-chat")
def text_chat(
  payload: TextChatRequest,
  db: Session = Depends(get_db),
  current_user: User = Depends(tutor_quota),
) -> StreamingResponse:
  require_own_game(db, payload.game_id, current_user)
  save_chat_message(db, payload.game_id, "user", payload.query)

  # Convert conversation history to LangChain message format
  conversation_history = [
    {"role": msg.role, "content": msg.content}
    for msg in payload.messages
  ]

  def event_generator():
    for event in run_agents_streaming(
      game_id=payload.game_id,
      query=payload.query,
      game_state_fen=payload.game_state_fen,
      game_history=payload.game_history,
      conversation_history=conversation_history
    ):
      if event.get("type") == "final" and event.get("main_answer"):
        save_chat_message(db, payload.game_id, "assistant", event["main_answer"])
      yield format_sse_event(event)

  return StreamingResponse(
    event_generator(),
    media_type="text/event-stream",
    headers={
      "Cache-Control": "no-cache",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no"
    }
  )


@agent_router.post("/audio-chat")
async def audio_chat(
    game_id: str = Form(...),
    audio: UploadFile = File(...),
    game_state_fen: str = Form(...),
    game_history: str = Form(default="[]"),
    messages: str = Form(default="[]"),
    db: Session = Depends(get_db),
    current_user: User = Depends(voice_quota),
) -> StreamingResponse:
  require_own_game(db, game_id, current_user)

  audio_bytes = await audio.read()
  transcription = transcribe_audio(audio_bytes, audio.filename or "audio.webm")
  save_chat_message(db, game_id, "user", transcription)

  logger.info("Transcription for game_id %s: %s", game_id, transcription)

  # Both arrive as JSON strings in the form body.
  try:
    conversation_history = json.loads(messages)
  except json.JSONDecodeError:
    conversation_history = []

  try:
    parsed_history = json.loads(game_history)
  except json.JSONDecodeError:
    parsed_history = []

  def event_generator():
    # First yield the transcription as a thought
    yield format_sse_event({
      "type": "thought",
      "agent": "transcription",
      "content": f"Transcribed: {transcription}"
    })

    for event in run_agents_streaming(
      game_id=game_id,
      query=transcription,
      game_state_fen=game_state_fen,
      game_history=parsed_history,
      transcription=transcription,
      conversation_history=conversation_history
    ):
      if event.get("type") == "final" and event.get("main_answer"):
        save_chat_message(db, game_id, "assistant", event["main_answer"])
      yield format_sse_event(event)

  return StreamingResponse(
    event_generator(),
    media_type="text/event-stream",
    headers={
      "Cache-Control": "no-cache",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no"
    }
  )



chat_router = APIRouter()
chat_router.include_router(agent_router)
