from pydantic import BaseModel, Field
from typing import Optional

class ToolCall(BaseModel):
  name: str
  arguments: dict

class TextChatRequest(BaseModel):
  query: str = Field(..., description="The query made by the user.")
  game_state_fen: str = Field(..., description="The current game state in the FEN string format.")

class AudioChatRequest(BaseModel):
  game_state_fen: str = Field(..., description="The current game state in the FEN string format.")
  filename: str = "audio.webm"

class ChatResponse(BaseModel):
  move_answer: str = Field(..., description="The updated FEN string after making the move.")
  tutor_answer: str = Field(..., description="The tutor's response to the user's command.")
  answer: str = Field(..., description="The orchestrator's response to the user's command.")
  transcription: Optional[str] = Field(None, description="The transcription of the audio command, if applicable.")