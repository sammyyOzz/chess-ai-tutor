from celery import Celery

from api.core.config import config


redis_conn = f"redis://{config.REDIS_HOST}:{config.REDIS_PORT}/0"
celery_app = Celery("chess", broker=redis_conn, backend=redis_conn, include=["api.tasks.email"])