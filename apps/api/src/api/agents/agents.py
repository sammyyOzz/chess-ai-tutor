from api.agents.utils.prompt_management import prompt_template_config
from langchain_core.messages import convert_to_openai_messages, AIMessage, ToolMessage
from langgraph.config import get_stream_writer
from langsmith.wrappers import wrap_openai
from langsmith import traceable, get_current_run_tree
from openai import OpenAI
from pydantic import BaseModel, Field
from api.api.models import ToolCall
from typing import List
from api.agents.utils.utils import format_ai_message
from api.core.config import config

import instructor


class MoveAgentResponse(BaseModel):
  from_square: str = Field(description="The chess piece location.")
  to_square: str = Field(description="The chess piece destination.")
  move_error: str = Field(description="An explanation as to why the intended move is not legal.")
  move_message: str = Field(default="", description="One short sentence telling the user the move was played.")
  final_answer: bool = False
  tool_calls: List[ToolCall] = []
  
class TutorAgentResponse(BaseModel):
  tutor_answer: str = Field(description="The tutor answer to the user's query.")
  final_answer: bool = False
  tool_calls: List[ToolCall] = []

class Delegation(BaseModel):
  agent: str
  task: str

class OrchestratorAgentResponse(BaseModel):
  next_agent: str
  # Read by the graph: a plan naming a single agent means there is nothing left
  # to decide once that agent answers, so the return trip here is skipped.
  plan: List[Delegation]
  final_answer: bool = False
  clarification: str = Field(
    default="",
    description="What to say to the user when no agent is being delegated to — a rejection or a request to clarify. Empty whenever an agent is doing the work.",
  )


# The key comes from the settings rather than the ambient environment: outside
# the container nothing exports it, and OpenAI() reads os.environ directly.
wrapper = wrap_openai(OpenAI(api_key=config.OPENAI_API_KEY))
client = instructor.from_openai(wrapper)


# Used for the tutor's second pass, once its tools have run. The structured
# fields it fills on the first pass are all decided by then, so this pass asks
# only for the answer itself and can be streamed straight to the user.
ANSWER_FROM_TOOL_RESULTS = (
  "The tools you asked for have run and their results are in the conversation above. "
  "Write your answer to the user's query now, using those results. "
  "Reply with the answer itself as plain prose — no JSON, no tool calls, and no "
  "mention of the tools or of this instruction."
)


@traceable(
  name="move_agent",
  run_type="llm",
  metadata={"ls_provider": "openai", "model": "gpt-4.1"}
)
def move_agent(state) -> dict:
  template = prompt_template_config("api/agents/prompts/move_agent.yaml", "move_agent")

  prompt = template.render(
    available_tools=state.move_agent.available_tools
  )

  messages = state.messages

  # conversation = []

  # for message in messages:
  #   conversation.append(convert_to_openai_messages(message))

  conversation = []
  
  for message in messages:
    result = convert_to_openai_messages(message)
    conversation.extend(result if isinstance(result, list) else [result])

  response, raw_response = client.chat.completions.create_with_completion(
    model="gpt-4.1",
    response_model=MoveAgentResponse,
    messages=[{"role": "system", "content": prompt}, *conversation],
    temperature=0,
  )

  if response.move_error:
    move_content = f"[move_agent result] -> {response.move_error}"
  else:
    move_content = f"[move_agent result] -> from_square: {response.from_square}, to_square: {response.to_square}"

  ai_message = format_ai_message(move_content, response.tool_calls)

  update = {
    "messages": [ai_message],
    "move_agent": {
      "tool_calls": [tool_call.model_dump() for tool_call in response.tool_calls],
      "iteration": state.move_agent.iteration + 1,
      "final_answer": response.final_answer,
      "available_tools": state.move_agent.available_tools
    },
    "from_square": response.from_square,
    "to_square": response.to_square,
    "move_error": response.move_error
  }

  # The reply the user reads, in the words of the agent that did the work.
  # move_message is optional in the schema, so a model that fills only the
  # squares would otherwise leave the user with a blank reply after a move
  # that was actually played.
  if response.final_answer:
    fallback = (
      f"Played {response.from_square} to {response.to_square}."
      if response.from_square and response.to_square
      else ""
    )
    update["main_answer"] = response.move_error or response.move_message or fallback

  return update


@traceable(
  name="tutor_agent",
  run_type="llm",
  metadata={"ls_provider": "openai", "model": "gpt-4.1"}
)
def tutor_agent(state) -> dict:
  template = prompt_template_config("api/agents/prompts/tutor_agent.yaml", "tutor_agent")

  prompt = template.render(
    available_tools=state.tutor_agent.available_tools,
    game_id=state.game_id
  )

  messages = state.messages

  # conversation = []

  # for message in messages:
  #   conversation.append(convert_to_openai_messages(message))

  conversation = []
  
  for message in messages:
    result = convert_to_openai_messages(message)
    conversation.extend(result if isinstance(result, list) else [result])

  # With the tools already run there is nothing left to decide, only prose to
  # write — so this asks for prose directly instead of a JSON object that has
  # to be complete before any of it can be shown. The tokens go out as they
  # arrive, which is the difference between the user waiting for the whole
  # answer and watching it appear.
  if messages and isinstance(messages[-1], ToolMessage):
    writer = get_stream_writer()

    stream = wrapper.chat.completions.create(
      model="gpt-4.1",
      messages=[
        {"role": "system", "content": prompt},
        *conversation,
        {"role": "system", "content": ANSWER_FROM_TOOL_RESULTS},
      ],
      temperature=0,
      stream=True,
    )

    parts = []
    for chunk in stream:
      if not chunk.choices:
        continue
      delta = chunk.choices[0].delta.content
      if delta:
        parts.append(delta)
        writer({"type": "content", "chunk": delta})

    tutor_answer = "".join(parts)

    return {
      "messages": [format_ai_message(f"[tutor_agent result] -> {tutor_answer}", [])],
      "tutor_agent": {
        "tool_calls": [],
        "iteration": state.tutor_agent.iteration + 1,
        "final_answer": True,
        "available_tools": state.tutor_agent.available_tools
      },
      "tutor_answer": tutor_answer,
      "main_answer": tutor_answer,
    }

  response, raw_response = client.chat.completions.create_with_completion(
    model="gpt-4.1",
    response_model=TutorAgentResponse,
    messages=[{"role": "system", "content": prompt}, *conversation],
    temperature=0,
  )

  content = f"[tutor_agent result] -> {response.tutor_answer}"

  ai_message = format_ai_message(content, response.tool_calls)

  update = {
    "messages": [ai_message],
    "tutor_agent": {
      "tool_calls": [tool_call.model_dump() for tool_call in response.tool_calls],
      "iteration": state.tutor_agent.iteration + 1,
      "final_answer": response.final_answer,
      "available_tools": state.tutor_agent.available_tools
    },
    "tutor_answer": response.tutor_answer,
  }

  # The tutor already writes for the user, so its answer is the reply rather
  # than raw material for someone else to rewrite.
  if response.final_answer:
    update["main_answer"] = response.tutor_answer

  return update



@traceable(
  name="orchestrator_agent",
  run_type="llm",
  metadata={"ls_provider": "openai", "model": "gpt-4.1"}
)
def orchestrator_agent(state) -> dict:
  template = prompt_template_config("api/agents/prompts/orchestrator_agent.yaml", "orchestrator_agent")

  prompt = template.render()

  messages = state.messages

  # conversation = []

  # for message in messages:
  #   conversation.append(convert_to_openai_messages(message))

  conversation = []
  
  for message in messages:
    result = convert_to_openai_messages(message)
    conversation.extend(result if isinstance(result, list) else [result])

  response, raw_response = client.chat.completions.create_with_completion(
    model="gpt-4.1",
    response_model=OrchestratorAgentResponse,
    messages=[{"role": "system", "content": prompt}, *conversation],
    temperature=0,
  )

  current_run = get_current_run_tree()

  if current_run:
    current_run.metadata["usage_metadata"] = {
      "input_tokens": raw_response.usage.prompt_tokens,
      "output_tokens": raw_response.usage.completion_tokens,
      "total_tokens": raw_response.usage.total_tokens,
    }

    trace_id = str(getattr(current_run, "trace_id", current_run.id))

  # The orchestrator only speaks for itself when it is not delegating — turning
  # a request down, or asking what was meant. Anything an agent did is reported
  # in that agent's own words, so there is no second pass to reword it here.
  speaks_directly = response.final_answer and not response.next_agent
  answer = response.clarification if speaks_directly else ""

  ai_message = [AIMessage(content=answer)] if answer else []

  update = {
    "messages": ai_message,
    "orchestrator_agent": {
      "iteration": state.orchestrator_agent.iteration + 1,
      "final_answer": response.final_answer,
      "next_agent": response.next_agent,
      "plan": [data.model_dump() for data in response.plan],
    },
  }

  # Leave main_answer alone when an agent has already written it; only a
  # clarification of its own replaces it.
  if answer:
    update["main_answer"] = answer

  return update

