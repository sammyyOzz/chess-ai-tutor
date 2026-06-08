from pydantic import BaseModel, Field
from typing import Optional

class ToolCall(BaseModel):
  name: str
  arguments: dict

class TextChatRequest(BaseModel):
  user_command: str = Field(..., description="The move request made by the user.")
  game_state_fen: str = Field(..., description="The current game state in the FEN string format.")

class AudioChatRequest(BaseModel):
  user_command: bytes = Field(..., description="The move request made by the user in audio format.")
  game_state_fen: str = Field(..., description="The current game state in the FEN string format.")
  filename: str = "audio.webm"

class ChatResponse(BaseModel):
  move_answer: str = Field(..., description="The updated FEN string after making the move.")
  tutor_answer: str = Field(..., description="The tutor's response to the user's command.")
  result_type: str = Field(..., description="The type of result, either 'fen', 'text', or 'error'.")
  transcription: Optional[str] = Field(None, description="The transcription of the audio command, if applicable.")