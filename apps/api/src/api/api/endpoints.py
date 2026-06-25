from fastapi import Request, APIRouter, UploadFile, File, Form
from fastapi.responses import StreamingResponse
from api.api.models import TextChatRequest, AudioChatRequest, ChatResponse, ComputerMoveRequest, ComputerMoveResponse, AnalyzeRequest
from api.agents.graph import run_agents, run_agents_streaming
from api.agents.utils.transcribe import transcribe_audio
from api.agents.tools import get_best_move
from api.api.tasks import analyze_move_background
from fastapi import BackgroundTasks

import json
import logging


logging.basicConfig(
  level=logging.INFO,
  format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger(__name__)


agent_router = APIRouter()
router = APIRouter()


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


# =======================================================================
# REGULAR ROUTES
# =======================================================================

@router.post("/computer-move")
def computer_move(request: Request, payload: ComputerMoveRequest) -> ComputerMoveResponse:
  best_move = get_best_move(payload.game_state_fen)

  return best_move

# @router.post("/analyze/{game_id}")
# async def trigger_analysis(game_id: str, body: AnalyzeRequest):
#   analyze_move_background.delay(game_id, body.game_history)
#   return {"status": "analysis started"}

@router.post("/analyze/{game_id}")
async def trigger_analysis(game_id: str, body: AnalyzeRequest, background_tasks: BackgroundTasks):
    background_tasks.add_task(analyze_move_background.delay, game_id, body.game_history)
    return {"status": "analysis started"}


api_router = APIRouter()
api_router.include_router(agent_router, prefix="/agent", tags=["agent"])
api_router.include_router(router, prefix="")
