from api.core.logging import get_logger
from fastapi import Request, APIRouter, UploadFile, File, Form
from fastapi.responses import StreamingResponse
from api.api.models import TextChatRequest
from api.agents.graph import run_agents_streaming
from api.agents.utils.transcribe import transcribe_audio

import json


logger = get_logger(__name__)


agent_router = APIRouter()


def format_sse_event(data: dict) -> str:
  """Format data as an SSE event."""
  return f"data: {json.dumps(data)}\n\n"

# =======================================================================
# AGENT ROUTES
# =======================================================================

@agent_router.post("/text-chat")
def text_chat(request: Request, payload: TextChatRequest) -> StreamingResponse:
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
    game_history: list[str] = [],
    messages: str = Form(default="[]")
) -> StreamingResponse:

  audio_bytes = await audio.read()
  transcription = transcribe_audio(audio_bytes, audio.filename or "audio.webm")

  print("======================================================================================")
  print(f"Transcription: {transcription}")
  print("======================================================================================")

  # Parse conversation history from form data
  try:
    conversation_history = json.loads(messages)
  except json.JSONDecodeError:
    conversation_history = []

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
      game_history=game_history,
      transcription=transcription,
      conversation_history=conversation_history
    ):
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
chat_router.include_router(agent_router, prefix="/agent", tags=["agent"])
