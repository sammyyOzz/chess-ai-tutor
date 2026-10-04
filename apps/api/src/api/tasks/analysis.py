from api.tasks.celery import celery_app
from api.services.analysis import analyze_game_history_service

@celery_app.task
def analyze_move_background(game_id: str, moves: list[str], depth: int | None = None):
  analyze_game_history_service(moves, game_id=game_id, depth=depth)