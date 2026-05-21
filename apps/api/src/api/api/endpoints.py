from fastapi import Request, APIRouter, UploadFile, File, Form
from api.api.models import TextChatRequest, AudioChatRequest, ChatResponse
from api.agents.graph import run_move_agent
from api.agents.utils.transcribe import transcribe_audio

import logging


logging.basicConfig(
  level=logging.INFO,
  format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger(__name__)


agent_router = APIRouter()


@agent_router.post("/test")
def test_endpoint(request: Request, payload: dict) -> dict:

  return {"message": f"Test endpoint is working, returns input: {payload.get('data')}"}


@agent_router.post("/text-chat")
def text_chat(request: Request, payload: TextChatRequest) -> ChatResponse:

  result = run_move_agent(
    user_command=payload.user_command, 
    game_state_fen=payload.game_state_fen
  )

  return ChatResponse(
    answer=result["answer"],
    result_type=result["result_type"]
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

    result = run_move_agent(
      user_command=transcription,
      game_state_fen=game_state_fen
    )

    return ChatResponse(
      answer=result["answer"],
      result_type=result["result_type"],
      transcription=transcription
    )


api_router = APIRouter()
api_router.include_router(agent_router, prefix="/agent", tags=["agent"])
