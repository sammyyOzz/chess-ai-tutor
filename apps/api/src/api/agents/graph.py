from pydantic import BaseModel, Field
from typing import List, Dict, Any, Annotated
from operator import add
from langgraph.graph import StateGraph, START, END
from langgraph.prebuilt import ToolNode
from api.agents.tools import update_fen, get_legal_moves
from api.agents.utils.utils import get_tool_descriptions
from api.agents.utils.chess import fen_to_piece_map
from api.agents.agents import move_agent

import json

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
  result_type: str = ""


# ===== Edges =====

def move_agent_tool_edge(state) -> str:
  """Decide whether to continue or end"""

  if state.move_agent.final_answer:
    return "end"
  elif state.move_agent.iteration > 2:
    return "end"
  elif len(state.move_agent.tool_calls) > 0:
    return "tools"
  else:
    return "end"


# ===== Workflow =====

workflow = StateGraph(State)

move_agent_tools = [update_fen, get_legal_moves]
move_agent_tool_node = ToolNode(move_agent_tools)
move_agent_tool_descriptions = get_tool_descriptions(move_agent_tools)

workflow.add_node("move_agent", move_agent)
workflow.add_node("move_agent_tool_node", move_agent_tool_node)

workflow.add_edge(START, "move_agent")

workflow.add_conditional_edges(
  "move_agent",
  move_agent_tool_edge,
  {
    "tools": "move_agent_tool_node",
    "end": END
  },
)

workflow.add_edge("move_agent_tool_node", "move_agent")

graph = workflow.compile()


def run_move_agent(user_command: str, game_state_fen: str) -> dict:

  content = {
    "user_command": user_command,
    "fen": game_state_fen,
    "piece_map": fen_to_piece_map(game_state_fen)
  }

  content_as_string = json.dumps(content)

  initial_state = {
    "messages": [{
      "role": "user", 
      "content": f"{content_as_string}"
    }],
    "move_agent": {
      "iteration": 0,
      "final_answer": False,
      "available_tools": move_agent_tool_descriptions,
      "tool_calls": []   
    },
  }

  result = graph.invoke(initial_state)
  
  return {
    "answer": result.get("answer", ""),
    "result_type": result.get("result_type", "")
  }