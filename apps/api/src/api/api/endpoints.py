from fastapi import Request, APIRouter, UploadFile, File, Form
from api.api.models import TextChatRequest, AudioChatRequest, ChatResponse
from api.agents.graph import run_agents
from api.agents.utils.transcribe import transcribe_audio

import logging


logging.basicConfig(
  level=logging.INFO,
  format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger(__name__)


agent_router = APIRouter()


@agent_router.post("/text-chat")
def text_chat(request: Request, payload: TextChatRequest) -> ChatResponse:

  result = run_agents(
    query=payload.query, 
    game_state_fen=payload.game_state_fen
  )

  return ChatResponse(
    move_answer=result.get("move_answer", ""),
    tutor_answer=result.get("tutor_answer", ""),
    answer=result.get("answer", "")
  )


@agent_router.post("/audio-chat")
async def audio_chat(
    audio: UploadFile = File(...),
    game_state_fen: str = Form(...)
) -> ChatResponse:

    audio_bytes = await audio.read()
    transcription = transcribe_audio(audio_bytes, audio.filename or "audio.webm")

    print("======================================================================================")
    print(f"Transcription: {transcription}")
    print("======================================================================================")

    result = run_agents(
      query=transcription,
      game_state_fen=game_state_fen
    )

    return ChatResponse(
      move_answer=result.get("move_answer", ""),
      tutor_answer=result.get("tutor_answer", ""),
      answer=result.get("answer", ""),
      transcription=transcription
    )


api_router = APIRouter()
api_router.include_router(agent_router, prefix="/agent", tags=["agent"])
