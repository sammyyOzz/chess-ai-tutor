from api.agents.utils.prompt_management import prompt_template_config
from langchain_core.messages import convert_to_openai_messages, AIMessage
from langsmith.wrappers import wrap_openai
from langsmith import traceable, get_current_run_tree
from openai import OpenAI
from pydantic import BaseModel, Field
from api.api.models import ToolCall
from typing import List
from api.agents.utils.utils import format_ai_message

import instructor


class MoveAgentResponse(BaseModel):
  answer: str = Field(description="The updated FEN string after making the move.")
  result_type: str = Field(description="The type of result, either 'fen', 'text', or 'error'.")
  final_answer: bool = False
  tool_calls: List[ToolCall] = []

class TutorAgentResponse(BaseModel):
  answer: str = Field(description="The answer to the user's query.")
  result_type: str = Field(description="The result of the query, either 'text' or 'error'.")
  final_answer: bool = False
  tool_calls: List[ToolCall] = []

class Delegation(BaseModel):
  agent: str
  task: str

class OrchestratorAgentResponse(BaseModel):
  next_agent: str
  plan: List[Delegation] # Not used in any way except for debugging purposes
  final_answer: bool = False
  answer: str



@traceable(
  name="move_agent",
  run_type="llm",
  metadata={"ls_provider": "openai", "model": "gpt-4.1-mini"}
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

  wrapper = wrap_openai(OpenAI())
  client = instructor.from_openai(wrapper)

  response, raw_response = client.chat.completions.create_with_completion(
    model="gpt-4.1-mini",
    response_model=MoveAgentResponse,
    messages=[{"role": "system", "content": prompt}, *conversation],
    temperature=0,
  )

  ai_message = format_ai_message(response)

  return {
    "messages": [ai_message],
    "move_agent": {
      "tool_calls": [tool_call.model_dump() for tool_call in response.tool_calls],
      "iteration": state.move_agent.iteration + 1,
      "final_answer": response.final_answer,
      "available_tools": state.move_agent.available_tools
    },
    "move_answer": response.answer,
    "result_type": response.result_type,
  }


@traceable(
  name="tutor_agent",
  run_type="llm",
  metadata={"ls_provider": "openai", "model": "gpt-4.1-mini"}
)
def tutor_agent(state) -> dict:
  template = prompt_template_config("api/agents/prompts/tutor_agent.yaml", "tutor_agent")

  prompt = template.render(
    available_tools=state.tutor_agent.available_tools
  )

  messages = state.messages

  # conversation = []

  # for message in messages:
  #   conversation.append(convert_to_openai_messages(message))

  conversation = []
  
  for message in messages:
    result = convert_to_openai_messages(message)
    conversation.extend(result if isinstance(result, list) else [result])

  wrapper = wrap_openai(OpenAI())
  client = instructor.from_openai(wrapper)

  response, raw_response = client.chat.completions.create_with_completion(
    model="gpt-4.1-mini",
    response_model=TutorAgentResponse,
    messages=[{"role": "system", "content": prompt}, *conversation],
    temperature=0,
  )

  ai_message = format_ai_message(response)

  return {
    "messages": [ai_message],
    "tutor_agent": {
      "tool_calls": [tool_call.model_dump() for tool_call in response.tool_calls],
      "iteration": state.tutor_agent.iteration + 1,
      "final_answer": response.final_answer,
      "available_tools": state.tutor_agent.available_tools
    },
    "tutor_answer": response.answer,
    "result_type": response.result_type,
  }


@traceable(
  name="orchestrator_agent",
  run_type="llm",
  metadata={"ls_provider": "openai", "model": "gpt-4.1-mini"}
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
  
  wrapper = wrap_openai(OpenAI())
  client = instructor.from_openai(wrapper)

  response, raw_response = client.chat.completions.create_with_completion(
    model="gpt-4.1-mini",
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
      content=response.answer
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
    "answer": response.answer if response.final_answer else "",
  }
