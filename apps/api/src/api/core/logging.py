import logging
from logging.handlers import RotatingFileHandler
import os

# Absolute inside the container, where compose mounts ./logs. Relative to the
# working directory anywhere else, so importing the app does not require /app
# to exist or be writable.
LOG_DIR = os.environ.get("LOG_DIR", "/app/logs" if os.path.isdir("/app") else "logs")

def setup_logging() -> None:
    os.makedirs(LOG_DIR, exist_ok=True)

    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
        handlers=[
            logging.StreamHandler(),
            RotatingFileHandler(
                f"{LOG_DIR}/app.log",
                maxBytes=10 * 1024 * 1024,
                backupCount=5
            )
        ]
    )

def get_logger(name: str) -> logging.Logger:
    return logging.getLogger(name)