from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from pydantic import BaseModel, Field
from typing import List, Dict, Any, Annotated
from operator import add
from langgraph.graph import StateGraph, START, END
from langgraph.prebuilt import ToolNode
from api.agents.tools import get_best_move, get_legal_moves, compare_moves, analyze_game_history
from api.agents.utils.utils import get_tool_descriptions
from api.agents.utils.chess import fen_to_piece_map
from api.agents.agents import move_agent, orchestrator_agent, tutor_agent

import json

class ToolCall(BaseModel):
  name: str
  arguments: dict

class AgentProperties(BaseModel):
  tool_calls: List[ToolCall] = []
  iteration: int = 0
  final_answer: bool = False
  available_tools: List[Dict[str, Any]] = []

class Delegation(BaseModel):
  agent: str
  task: str

class OrchestratorAgentProperties(BaseModel):
  iteration: int = 0
  final_answer: bool = False
  next_agent: str = ""
  plan: List[Delegation] = []

class State(BaseModel):
  messages: Annotated[List[Any], add] = []
  move_agent: AgentProperties = Field(default_factory=AgentProperties)
  tutor_agent: AgentProperties = Field(default_factory=AgentProperties)
  orchestrator_agent: OrchestratorAgentProperties = Field(default_factory=OrchestratorAgentProperties)
  from_square: str = ""
  to_square: str = ""
  move_error: str = ""
  tutor_answer: str = ""
  main_answer: str = ""
  game_history: List[str] = []
  game_id: str = ""

# ===== Edges =====

def _plan_is_only(state, agent_name: str) -> bool:
  """Whether the orchestrator's plan named this agent and nobody else.

  When it did, the agent that just answered was the whole plan, and handing
  control back would only be asking the orchestrator to agree that the work is
  finished — a round trip whose answer is already known. A plan with more steps
  in it still needs the orchestrator to decide what comes next.
  """
  plan = state.orchestrator_agent.plan
  return len(plan) == 1 and plan[0].agent == agent_name


def move_agent_tool_edge(state) -> str:
  """Decide whether to call tools, hand back, or finish"""

  if state.move_agent.final_answer:
    return "done" if _plan_is_only(state, "move_agent") else "orchestrator"
  elif state.move_agent.iteration > 2:
    # Out of iterations without an answer: the agent has written nothing for
    # the user, so ending here would finish the run with nothing to say. The
    # orchestrator gets the last word instead.
    return "orchestrator"
  elif len(state.move_agent.tool_calls) > 0:
    return "tools"
  else:
    return "orchestrator"

def tutor_agent_tool_edge(state) -> str:
  """Decide whether to call tools, hand back, or finish"""

  if state.tutor_agent.final_answer:
    return "done" if _plan_is_only(state, "tutor_agent") else "orchestrator"
  elif state.tutor_agent.iteration > 2:
    # See move_agent_tool_edge: the iteration cap is not an answer.
    return "orchestrator"
  elif len(state.tutor_agent.tool_calls) > 0:
    return "tools"
  else:
    return "orchestrator"

def orchestrator_agent_edge(state):
  if state.from_square and state.to_square:
    return "end"
  if state.orchestrator_agent.iteration > 2:
    return "end"
  elif state.orchestrator_agent.final_answer:
    return "end"
  elif state.orchestrator_agent.next_agent == "move_agent":
    return "move_agent"
  elif state.orchestrator_agent.next_agent == "tutor_agent":

    if state.tutor_agent.final_answer:
      return "end"

    return "tutor_agent"
  else:
    return "end"


# ===== Workflow =====

workflow = StateGraph(State)

move_agent_tools = [get_legal_moves]
move_agent_tool_node = ToolNode(move_agent_tools)
move_agent_tool_descriptions = get_tool_descriptions(move_agent_tools)

tutor_agent_tools = [get_best_move, get_legal_moves, compare_moves, analyze_game_history]
tutor_agent_tool_node = ToolNode(tutor_agent_tools)
tutor_agent_tool_descriptions = get_tool_descriptions(tutor_agent_tools)

workflow.add_node("orchestrator_agent", orchestrator_agent)

workflow.add_node("move_agent", move_agent)
workflow.add_node("move_agent_tool_node", move_agent_tool_node)

workflow.add_node("tutor_agent", tutor_agent)
workflow.add_node("tutor_agent_tool_node", tutor_agent_tool_node)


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
    "orchestrator": "orchestrator_agent",
    "done": END
  },
)

workflow.add_conditional_edges(
  "tutor_agent",
  tutor_agent_tool_edge,
  {
    "tools": "tutor_agent_tool_node",
    "orchestrator": "orchestrator_agent",
    "done": END
  },
)

workflow.add_edge("move_agent_tool_node", "move_agent")
workflow.add_edge("tutor_agent_tool_node", "tutor_agent")

graph = workflow.compile()


def run_agents(query: str, game_state_fen: str, game_history: list[str]) -> dict:

  content = {
    "query": query,
    "fen": game_state_fen,
    "game_history": game_history,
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
      "next_agent": "",
      "plan": [],
    },
    "from_square": "",
    "to_square": "",
    "move_error": "",
    "tutor_answer": "",
    "main_answer": "",
    "game_history": content["game_history"],
  }

  result = graph.invoke(initial_state)

  return {
    "from_square": result.get("from_square", ""),
    "to_square": result.get("to_square", ""),
    "move_error": result.get("move_error", ""),
    "tutor_answer": result.get("tutor_answer", ""),
    "main_answer": result.get("main_answer", ""),
  }


def run_agents_streaming(
    game_id: str,
    query: str, 
    game_state_fen: str, 
    game_history: list[str],
    transcription: str = "", 
    conversation_history: List[Dict[str, str]] = None
  ):
  content = {
    "query": query,
    "fen": game_state_fen,
    "game_history": game_history,
    "piece_map": fen_to_piece_map(game_state_fen)
  }

  content_as_string = json.dumps(content)

  messages = []

  if conversation_history:
    recent_history = conversation_history[:-1]
    if len(recent_history) > 10:
      recent_history = recent_history[-10:]
    messages.extend(recent_history)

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
      "next_agent": "",
      "plan": [],
    },
    "from_square": "",
    "to_square": "",
    "move_error": "",
    "tutor_answer": "",
    "main_answer": "",
    "game_history": content["game_history"],
    "game_id": game_id
  }

  accumulated_state = {
    "from_square": "",
    "to_square": "",
    "move_error": "",
    "tutor_answer": "",
    "main_answer": ""
  }

  # "custom" carries the tutor's answer tokens as they are generated; "updates"
  # carries the per-node state changes the thoughts are built from. Asking for
  # both makes each event arrive tagged with which one it is.
  # What already reached the client as it was written, so the tail below knows
  # what the user has read and does not send it a second time.
  streamed_parts = []

  for mode, event in graph.stream(initial_state, stream_mode=["updates", "custom"]):
    if mode == "custom":
      if event.get("type") == "content":
        streamed_parts.append(event.get("chunk", ""))
      yield event
      continue

    for node_name, node_data in event.items():
      # Whichever node produced a piece of the reply, keep it. The node that
      # finalises owns the wording, so it is the one that wrote main_answer.
      for key in accumulated_state:
        if key in node_data:
          accumulated_state[key] = node_data[key]

      if node_name == "orchestrator_agent":
        orchestrator_data = node_data.get("orchestrator_agent", {})
        next_agent = orchestrator_data.get("next_agent", "")
        final_answer = orchestrator_data.get("final_answer", False)

        if final_answer:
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

  # The tutor's answer has already gone out token by token on the custom
  # channel. Anything else — a move confirmation, a refusal — is a sentence
  # that no one waited on, so it goes out whole rather than being replayed as
  # a typing animation.
  #
  # An agent that finishes after the tutor (the move its advice asked for)
  # writes its own main_answer over the tutor's. Appending rather than
  # replacing keeps the final answer equal to what the user actually read —
  # the client renders main_answer as the message, so replacing it would erase
  # the analysis they just watched arrive.
  streamed_text = "".join(streamed_parts)
  main_answer = accumulated_state["main_answer"]

  if not main_answer:
    accumulated_state["main_answer"] = streamed_text
  elif main_answer != streamed_text:
    addition = f"\n\n{main_answer}" if streamed_text else main_answer
    accumulated_state["main_answer"] = streamed_text + addition
    yield {
      "type": "content",
      "chunk": addition
    }

  yield {
    "type": "final",
    "from_square": accumulated_state["from_square"],
    "to_square": accumulated_state["to_square"],
    "move_error": accumulated_state["move_error"],
    "tutor_answer": accumulated_state["tutor_answer"],
    "main_answer": accumulated_state["main_answer"],
    "transcription": transcription
  }