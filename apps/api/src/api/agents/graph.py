from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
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
  answer: str = ""          # final answer from orchestrator (either move, explanation, or both)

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

  print("**********************************************************************")
  print(state.messages)
  print("**********************************************************************")

  if state.orchestrator_agent.iteration > 2:
    return "end"
  elif state.orchestrator_agent.final_answer:
    return "end"
  elif state.orchestrator_agent.next_agent == "move_agent":
    def _msg_content(msg):
      if isinstance(msg, dict):
        return msg.get("content", "")
      return getattr(msg, "content", str(msg))

    move_already_done = any(
      "[move_agent result]:" in str(_msg_content(msg))
      for msg in state.messages
    )
    if move_already_done:
      return "end"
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


def convert_dict_messages_to_langchain(messages: List[Dict[str, str]]) -> List[Any]:
  """Convert conversation history from dict format to LangChain message objects."""
  converted = []
  for msg in messages:
    role = msg.get("role", "")
    content = msg.get("content", "")
    if role == "user":
      converted.append(HumanMessage(content=content))
    elif role == "assistant":
      converted.append(AIMessage(content=content))
    elif role == "system":
      converted.append(SystemMessage(content=content))
  return converted


def run_agents(query: str, game_state_fen: str) -> dict:

  content = {
    "query": query,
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
  }

  result = graph.invoke(initial_state)

  return {
    "move_answer": result.get("move_answer", ""),
    "tutor_answer": result.get("tutor_answer", ""),
    "answer": result.get("answer", "")
  }


def run_agents_streaming(query: str, game_state_fen: str, transcription: str = "", conversation_history: List[Dict[str, str]] = None):
  """
  Streaming version of run_agents that yields thought updates during execution
  and streams the final answer token by token.
  Includes full conversation history for context.
  """
  content = {
    "query": query,
    "fen": game_state_fen,
    "piece_map": fen_to_piece_map(game_state_fen)
  }

  content_as_string = json.dumps(content)

  # Build message list with conversation history
  messages = []

  # Add system context message
  # messages.append({
  #   "role": "system",
  #   "content": "You are a chess tutor assistant. Use the conversation history to maintain context and provide helpful, relevant responses."
  # })

  # Add conversation history (excluding the last message which is the current query)
  if conversation_history:
    # Only use the most recent messages to avoid token limit issues
    # Keep last 10 messages for context
    recent_history = conversation_history[:-1]  # Exclude current query (already in content)
    if len(recent_history) > 10:
      recent_history = recent_history[-10:]
    messages.extend(recent_history)

  # Add current query
  messages.append({
    "role": "user",
    "content": f"{content_as_string}"
  })

  initial_state = {
    "messages": messages,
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
  }

  # Track accumulated state across the streaming execution
  accumulated_state = {
    "move_answer": "",
    "tutor_answer": "",
    "answer": ""
  }

  # Stream the graph execution
  for event in graph.stream(initial_state, stream_mode="updates"):
    for node_name, node_data in event.items():
      if node_name == "orchestrator_agent":
        orchestrator_data = node_data.get("orchestrator_agent", {})
        next_agent = orchestrator_data.get("next_agent", "")
        final_answer = orchestrator_data.get("final_answer", False)

        # Yield thought about what the orchestrator is doing
        if final_answer:
          accumulated_state["answer"] = node_data.get("answer", "")
          yield {
            "type": "thought",
            "agent": "orchestrator_agent",
            "content": "Finalizing response..."
          }
        elif next_agent:
          yield {
            "type": "thought",
            "agent": "orchestrator_agent",
            "content": f"Delegating to {next_agent.replace('_', ' ')}..."
          }
        else:
          plan = orchestrator_data.get("plan", [])
          if plan:
            plan_str = " → ".join([p.get("agent", "").replace("_", " ") for p in plan])
            yield {
              "type": "thought",
              "agent": "orchestrator_agent",
              "content": f"Planning: {plan_str}"
            }
          else:
            yield {
              "type": "thought",
              "agent": "orchestrator_agent",
              "content": "Analyzing your request..."
            }

      elif node_name == "move_agent":
        move_data = node_data.get("move_agent", {})
        tool_calls = move_data.get("tool_calls", [])
        final_answer = move_data.get("final_answer", False)

        if tool_calls:
          tool_names = [tc.get("name", "") for tc in tool_calls]
          yield {
            "type": "thought",
            "agent": "move_agent",
            "content": f"Using tools: {', '.join(tool_names)}..."
          }
        elif final_answer:
          accumulated_state["move_answer"] = node_data.get("move_answer", "")
          yield {
            "type": "thought",
            "agent": "move_agent",
            "content": "Move completed"
          }
        else:
          yield {
            "type": "thought",
            "agent": "move_agent",
            "content": "Processing move..."
          }

      elif node_name == "tutor_agent":
        tutor_data = node_data.get("tutor_agent", {})
        tool_calls = tutor_data.get("tool_calls", [])
        final_answer = tutor_data.get("final_answer", False)

        if tool_calls:
          tool_names = [tc.get("name", "") for tc in tool_calls]
          yield {
            "type": "thought",
            "agent": "tutor_agent",
            "content": f"Using tools: {', '.join(tool_names)}..."
          }
        elif final_answer:
          accumulated_state["tutor_answer"] = node_data.get("tutor_answer", "")
          yield {
            "type": "thought",
            "agent": "tutor_agent",
            "content": "Analysis complete"
          }
        else:
          yield {
            "type": "thought",
            "agent": "tutor_agent",
            "content": "Analyzing position..."
          }

      elif node_name == "move_agent_tool_node":
        yield {
          "type": "thought",
          "agent": "move_agent",
          "content": "Executing move..."
        }

      elif node_name == "tutor_agent_tool_node":
        yield {
          "type": "thought",
          "agent": "tutor_agent",
          "content": "Retrieving analysis..."
        }

  # After graph completes, stream the final answer character by character
  # to simulate natural typing/streaming effect
  final_answer = accumulated_state["answer"]
  if final_answer:
    # Stream in larger chunks for better performance but smooth visual effect
    chunk_size = 5
    for i in range(0, len(final_answer), chunk_size):
      chunk = final_answer[i:i+chunk_size]
      yield {
        "type": "content",
        "chunk": chunk
      }

  # Yield the final complete response
  yield {
    "type": "final",
    "move_answer": accumulated_state["move_answer"],
    "tutor_answer": accumulated_state["tutor_answer"],
    "answer": accumulated_state["answer"],
    "transcription": transcription
  }
