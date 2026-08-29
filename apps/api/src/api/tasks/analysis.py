# using celery + redis
from celery import Celery
from api.core.config import config
from api.services.analysis import analyze_game_history_service


redis_conn = f"redis://{config.REDIS_HOST}:{config.REDIS_PORT}/0"

celery_app = Celery("chess", broker=redis_conn, backend=redis_conn)

@celery_app.task
def analyze_move_background(game_id: str, moves: list[str], depth: int | None = None):
  analyze_game_history_service(moves, game_id=game_id, depth=depth)