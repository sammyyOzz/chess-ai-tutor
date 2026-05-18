from pydantic import BaseModel, Field
from typing import List, Dict, Any, Annotated
from operator import add


class ToolCall(BaseModel):
  name: str
  arguments: dict

class AgentProperties(BaseModel):
  iteration: int = 0
  available_tools: List[Dict[str, Any]] = []
  tool_calls: List[ToolCall] = []
  final_answer: bool = False

class State(BaseModel):
  messages: Annotated[List[Any], add] = []
  move_agent: AgentProperties = Field(default_factory=AgentProperties)
  answer: str = ""


def run_agent(transcript: str) -> dict:
  initial_state = {
    "messages": [{"role": "user", "content": transcript}],
    "move_agent": {
      "iteration": 0,
      "final_answer": False,
      # "available_tools": ,
      "tool_calls": []   
    },
  }

  return {}