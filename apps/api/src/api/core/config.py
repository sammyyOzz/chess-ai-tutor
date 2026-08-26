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
    # A game outlasts an hour easily; a short-lived token used to log players
    # out mid-match. Default to a week.
    JWT_EXPIRE_MINUTES: int = 60 * 24 * 7

    # ================================
    # GOOGLE SIGN-IN
    # ================================
    # OAuth client id from the Google Cloud console. The ID token the browser
    # sends must have been minted for it. Blank disables Google sign-in.
    GOOGLE_CLIENT_ID: str = ""

    # ================================
    # DATABASE
    # ================================
    DATABASE_URL: str

    # ================================
    # CORS
    # ================================
    # Comma-separated list of browser origins allowed to call the API.
    CORS_ORIGINS: str = "http://localhost:5173"

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    # extra="ignore" because the project's own .env also carries keys for
    # postgres, the client and LangSmith, which are not settings of this app.
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

config = Config()