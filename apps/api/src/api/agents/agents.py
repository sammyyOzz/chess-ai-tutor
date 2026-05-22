from api.agents.utils.prompt_management import prompt_template_config
from langchain_core.messages import convert_to_openai_messages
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


def move_agent(state) -> dict:
  template = prompt_template_config("api/agents/prompts/move_agent.yaml", "move_agent")

  prompt = template.render(
    available_tools=state.move_agent.available_tools
  )

  messages = state.messages

  conversation = []

  for message in messages:
    conversation.append(convert_to_openai_messages(message))

  client = instructor.from_openai(OpenAI())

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
    "result_type": response.result_type,
    "answer": response.answer,
  }