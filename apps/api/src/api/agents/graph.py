from langchain_core.messages import AIMessage
from pydantic import BaseModel, Field
from typing import List, Dict, Any, Annotated
from operator import add
from langgraph.graph import StateGraph, START, END
from langgraph.prebuilt import ToolNode
from api.agents.tools import get_best_move, update_fen, get_legal_moves
from api.agents.utils.utils import get_tool_descriptions
from api.agents.utils.chess import fen_to_piece_map
from api.agents.agents import move_agent, orchestrator_agent, tutor_agent

import json

class ToolCall(BaseModel):
  name: str
  arguments: dict

class AgentProperties(BaseModel):
  iteration: int = 0
  available_tools: List[Dict[str, Any]] = []
  tool_calls: List[ToolCall] = []
  final_answer: bool = False

class Delegation(BaseModel):
  agent: str
  task: str

class OrchestratorAgentProperties(BaseModel):
  iteration: int = 0
  final_answer: bool = False
  plan: List[Delegation] = []
  next_agent: str = ""

class State(BaseModel):
  messages: Annotated[List[Any], add] = []
  move_agent: AgentProperties = Field(default_factory=AgentProperties)
  tutor_agent: AgentProperties = Field(default_factory=AgentProperties)
  orchestrator_agent: OrchestratorAgentProperties = Field(default_factory=OrchestratorAgentProperties)
  move_answer: str = ""     # FEN from move agent
  tutor_answer: str = ""    # explanation from tutor agent
  result_type: str = ""     # "fen", "text", "fen_and_text", "error"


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
  
def tutor_agent_tool_edge(state) -> str:
  """Decide whether to continue or end"""

  if state.tutor_agent.final_answer:
    return "end"
  elif state.tutor_agent.iteration > 1:
    return "end"
  elif len(state.tutor_agent.tool_calls) > 0:
    return "tools"
  else:
    return "end"
  
def orchestrator_agent_edge(state):

  if state.orchestrator_agent.iteration > 2:
    return "end"
  elif state.orchestrator_agent.final_answer:
    return "end"
  elif state.orchestrator_agent.next_agent == "move_agent":
    return "move_agent"
  elif state.orchestrator_agent.next_agent == "tutor_agent":
    return "tutor_agent"
  else:
    return "end"
  
def inject_agent_result(state) -> dict:
  """Inject sub-agent results as an assistant message so orchestrator sees them."""
  results = []
  if state.move_answer:
    results.append(f"[move_agent result]: {state.move_answer}")
  if state.tutor_answer:
    results.append(f"[tutor_agent result]: {state.tutor_answer}")
  if results:
    return {"messages": [AIMessage(content="\n".join(results))]}
  return {}


# ===== Workflow =====

workflow = StateGraph(State)

move_agent_tools = [update_fen, get_legal_moves]
move_agent_tool_node = ToolNode(move_agent_tools)
move_agent_tool_descriptions = get_tool_descriptions(move_agent_tools)

tutor_agent_tools = [get_best_move]
tutor_agent_tool_node = ToolNode(tutor_agent_tools)
tutor_agent_tool_descriptions = get_tool_descriptions(tutor_agent_tools)

workflow.add_node("orchestrator_agent", orchestrator_agent)

workflow.add_node("move_agent", move_agent)
workflow.add_node("move_agent_tool_node", move_agent_tool_node)

workflow.add_node("tutor_agent", tutor_agent)
workflow.add_node("tutor_agent_tool_node", tutor_agent_tool_node)

workflow.add_node("inject_agent_result", inject_agent_result)


workflow.add_edge(START, "orchestrator_agent")

workflow.add_conditional_edges(
  "orchestrator_agent",
  orchestrator_agent_edge,
  {
    "move_agent": "move_agent",
    "tutor_agent": "tutor_agent",
    "end": END
  },
)

workflow.add_conditional_edges(
  "move_agent",
  move_agent_tool_edge,
  {
    "tools": "move_agent_tool_node",
    "end": "inject_agent_result"
  },
)

workflow.add_conditional_edges(
  "tutor_agent",
  tutor_agent_tool_edge,
  {
    "tools": "tutor_agent_tool_node",
    "end": "inject_agent_result"
  },
)

workflow.add_edge("move_agent_tool_node", "move_agent")
workflow.add_edge("tutor_agent_tool_node", "tutor_agent")
workflow.add_edge("inject_agent_result", "orchestrator_agent")   # ← new

graph = workflow.compile()


def run_agents(user_command: str, game_state_fen: str) -> dict:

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
    "tutor_agent": {
      "iteration": 0,
      "final_answer": False,
      "available_tools": tutor_agent_tool_descriptions,
      "tool_calls": []   
    },
    "orchestrator_agent": {
      "iteration": 0,
      "final_answer": False,
      "plan": [],
      "next_agent": ""
    },
    "move_answer": "",
    "tutor_answer": "",
    "result_type": "",
  }

  result = graph.invoke(initial_state)
  
  return {
    "move_answer": result.get("move_answer", ""),
    "tutor_answer": result.get("tutor_answer", ""),
    "result_type": result.get("result_type", "")
  }