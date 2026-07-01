from pydantic_settings import BaseSettings, SettingsConfigDict

class Config(BaseSettings):
    # ================================
    # API KEYS
    # ================================
    OPENAI_API_KEY: str
    GROQ_API_KEY: str
    GOOGLE_API_KEY: str

    # ================================
    # CHESS
    # ================================
    STOCKFISH_PATH: str

    # ================================
    # REDIS
    # ================================
    REDIS_HOST: str = "localhost"
    REDIS_PORT: int = 6379

    # ================================
    # JWT
    # ================================
    JWT_SECRET: str

    # ================================
    # DATABASE
    # ================================
    DATABASE_URL: str

    model_config = SettingsConfigDict(env_file=".env")

config = Config()