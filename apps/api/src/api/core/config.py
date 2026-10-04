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
    # EMAIL
    # ================================
    SMTP_HOST: str = "smtp.resend.com"
    SMTP_PORT: int = 587
    SMTP_USERNAME: str = "resend"
    SMTP_PASSWORD: str = ""
    MAIL_FROM: str = "The Chess Tutor <support@thechesstutor.com>"

    # ================================
    # CLIENT
    # ================================
    VITE_SITE_URL: str = "http://localhost:5173"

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
    # PAYSTACK
    # ================================
    # Secret key from the Paystack dashboard (Settings -> API Keys & Webhooks).
    # Blank disables billing: /billing/checkout returns 503 and everyone stays
    # on the free plan.
    PAYSTACK_SECRET_KEY: str = ""
    PAYSTACK_BASE_URL: str = "https://api.paystack.co"
    # Plan codes created on the Paystack account. Make them with
    # `make paystack-plans`, which prints the two codes to paste here.
    PAYSTACK_PLAN_CODE_MONTHLY: str = ""
    PAYSTACK_PLAN_CODE_QUARTERLY: str = ""
    # What the pricing page shows and what the plans are created with. Paystack
    # only accepts a currency the account is enabled for — USD usually has to be
    # requested separately, in which case switch this to NGN and set the amounts
    # in kobo below.
    PAYSTACK_CURRENCY: str = "USD"
    # In the currency's smallest unit: 700 cents = $7, 1900 = $19.
    PRO_MONTHLY_AMOUNT: int = 700
    PRO_QUARTERLY_AMOUNT: int = 1900

    # Where Paystack sends the browser back to after checkout. Must be a page
    # this app serves; see apps/client/src/pages/billing/callback.tsx.
    BILLING_CALLBACK_URL: str = "http://localhost:5173/billing/callback"

    # ================================
    # ADMIN ACCOUNT
    # ================================
    # Seeded on startup if it does not exist. The password is only ever set at
    # creation, so changing it afterwards is not undone by the next restart.
    # Blank ADMIN_EMAIL skips seeding entirely.
    ADMIN_EMAIL: str = ""
    ADMIN_USERNAME: str = ""
    ADMIN_PASSWORD: str = ""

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