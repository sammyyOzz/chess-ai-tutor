from api.agents.utils.prompt_management import prompt_template_config
from langchain_core.messages import convert_to_openai_messages, AIMessage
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
  plan: List[Delegation] # Not used in any way except for debugging purposes
  final_answer: bool = False
  main_answer: str


# The key comes from the settings rather than the ambient environment: outside
# the container nothing exports it, and OpenAI() reads os.environ directly.
wrapper = wrap_openai(OpenAI(api_key=config.OPENAI_API_KEY))
client = instructor.from_openai(wrapper)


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

  return {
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

  response, raw_response = client.chat.completions.create_with_completion(
    model="gpt-4.1",
    response_model=TutorAgentResponse,
    messages=[{"role": "system", "content": prompt}, *conversation],
    temperature=0,
  )

  content = f"[tutor_agent result] -> {response.tutor_answer}"

  ai_message = format_ai_message(content, response.tool_calls)

  return {
    "messages": [ai_message],
    "tutor_agent": {
      "tool_calls": [tool_call.model_dump() for tool_call in response.tool_calls],
      "iteration": state.tutor_agent.iteration + 1,
      "final_answer": response.final_answer,
      "available_tools": state.tutor_agent.available_tools
    },
    "tutor_answer": response.tutor_answer,
  }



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

  if response.final_answer:
    ai_message = [AIMessage(
      content=response.main_answer
    )]
  else:
    ai_message = []

  return {
    "messages": ai_message,
    "orchestrator_agent": {
      "iteration": state.orchestrator_agent.iteration + 1,
      "final_answer": response.final_answer,
      "next_agent": response.next_agent,
      "plan": [data.model_dump() for data in response.plan],
    },
    "main_answer": response.main_answer if response.final_answer else "",
  }

