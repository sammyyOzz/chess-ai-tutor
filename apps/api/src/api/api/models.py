from pydantic import BaseModel, Field
from typing import Optional, Literal, List

class Message(BaseModel):
  role: str = Field(..., description="The role of the message sender (user or assistant)")
  content: str = Field(..., description="The content of the message")

class ToolCall(BaseModel):
  name: str
  arguments: dict

class TextChatRequest(BaseModel):
  query: str = Field(..., description="The query made by the user.")
  game_state_fen: str = Field(..., description="The current game state in the FEN string format.")
  messages: List[Message] = Field(default_factory=list, description="Full conversation history for context.")

class AudioChatRequest(BaseModel):
  game_state_fen: str = Field(..., description="The current game state in the FEN string format.")
  filename: str = "audio.webm"
  messages: List[Message] = Field(default_factory=list, description="Full conversation history for context.")

class ChatResponse(BaseModel):
  move_answer: str = Field(..., description="The updated FEN string after making the move.")
  tutor_answer: str = Field(..., description="The tutor's response to the user's command.")
  answer: str = Field(..., description="The orchestrator's response to the user's command.")
  transcription: Optional[str] = Field(None, description="The transcription of the audio command, if applicable.")


# Streaming chunk types for Server-Sent Events

class ThoughtChunk(BaseModel):
  """A thought process update from an agent during execution."""
  type: Literal["thought"] = "thought"
  agent: str = Field(..., description="The agent producing the thought (orchestrator_agent, move_agent, tutor_agent)")
  content: str = Field(..., description="The thought content or status update")


class ContentChunk(BaseModel):
  """A content chunk for the final answer streaming."""
  type: Literal["content"] = "content"
  chunk: str = Field(..., description="A chunk of the final answer")


class FinalChunk(BaseModel):
  """The final complete response."""
  type: Literal["final"] = "final"
  move_answer: str = Field(..., description="The updated FEN string after making the move.")
  tutor_answer: str = Field(..., description="The tutor's response to the user's command.")
  answer: str = Field(..., description="The orchestrator's response to the user's command.")
  transcription: Optional[str] = Field(None, description="The transcription of the audio command, if applicable.")


class ErrorChunk(BaseModel):
  """An error chunk if something goes wrong."""
  type: Literal["error"] = "error"
  message: str = Field(..., description="Error message")
