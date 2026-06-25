# using celery + redis
from celery import Celery
from api.utils.redis import redis_client
from api.agents.tools import analyze_game_history
import json
import os


redis_host = os.getenv("REDIS_HOST", "localhost")
redis_port = os.getenv("REDIS_PORT", 6379)

redis_conn = f"redis://{redis_host}:{redis_port}/0"

celery_app = Celery("chess", broker=redis_conn, backend=redis_conn)

@celery_app.task
def analyze_move_background(game_id: str, moves: list[str]):
    analyze_game_history(moves, game_id=game_id)