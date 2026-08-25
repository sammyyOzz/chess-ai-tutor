from openai import OpenAI
from api.core.config import config

client = OpenAI(api_key=config.OPENAI_API_KEY)


def transcribe_audio(audio_bytes: bytes, filename: str = "audio.webm") -> str:
  
  transcription = client.audio.transcriptions.create(
    file=(filename, audio_bytes, "audio/webm"),
    model="whisper-1",
    response_format="text",
    language="en",
    prompt="Chess move command or request. Examples: Knight to E4, castle kingside, pawn takes D5. It could also be a request about the game state, or explanations about the chess game.",
  )

  return transcription