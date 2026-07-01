import json
from api.core.redis import redis_client

def get_cached_analysis(game_id: str) -> dict | None:
  cached = redis_client.get(f"analysis:{game_id}")
  if cached:
    return json.loads(cached)
  return None

def set_cached_analysis(game_id: str, analysis: dict, ttl: int = 3600) -> None:
  redis_client.set(f"analysis:{game_id}", json.dumps(analysis), ex=ttl)