import re
import json

_INTERNAL_RE = re.compile(r"^\[\w+ result\]")


def role_and_content(m):
  if isinstance(m, dict):
    return m.get("role"), m.get("content")
  role = {"human": "user", "ai": "assistant"}.get(m.type, m.type)
  return role, m.content


def format_langgraph_messages(messages):
  formatted = []

  for m in messages:
    role, content = role_and_content(m)

    if role not in ("user", "assistant"):
      continue
    if not isinstance(content, str) or not content.strip():
      continue

    if role == "user":
      try:
        content = json.loads(content)["query"]
      except (ValueError, KeyError, TypeError):
        pass
    elif _INTERNAL_RE.match(content):
      continue

    # Skip an assistant message identical to the one just before it
    if formatted and role == "assistant" and formatted[-1] == {"role": role, "content": content}:
      continue

    formatted.append({"role": role, "content": content})

  return formatted