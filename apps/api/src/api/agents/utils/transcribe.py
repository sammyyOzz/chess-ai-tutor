from openai import OpenAI

client = OpenAI()

def transcribe_audio(file: bytes) -> str:
  with open(file, "rb") as audio_file:

    transcription = client.audio.transcriptions.create(
      file=audio_file,
      model="whisper-1",
      response_format="text",
      language="en",
      prompt="Chess move command or request. Examples: Knight to E4, castle kingside, pawn takes D5. It could also be a request about the game state, or explanations about the chess game.",
    )

  return transcription