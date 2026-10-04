run:
	uv sync
	docker compose up --build

stop:
	docker compose down

# Needs postgres up (`make run`, or `docker compose up -d postgres`). Runs
# against a separate chess_test database, never the development one.
test:
	cd apps/api && uv run --package api pytest

# Runs the API on the host instead of in its container. Needs postgres and
# redis from compose, and a local stockfish binary (see STOCKFISH_PATH in
# .env). Three settings in .env name compose services or paths that only exist
# inside the container, so they are overridden here:
#   DATABASE_URL  host `postgres` -> localhost, via the published port
#   REDIS_HOST    same
#   LOG_DIR       ./logs is written by the container as root, so use our own
# Stop the containerised one first: docker compose stop api
API_PORT ?= 8000
api:
	@DATABASE_URL="$$(grep -E '^DATABASE_URL=' .env | cut -d= -f2- | sed 's/@postgres:/@localhost:/')" \
	REDIS_HOST=localhost \
	LOG_DIR=.logs \
	uv run --package api uvicorn api.app:app --reload --port $(API_PORT)

# Creates the two Pro plans on the Paystack account named by PAYSTACK_SECRET_KEY
# and prints the plan codes to paste into .env. Run once per account.
# Runs from the repo root so the config finds .env there.
paystack-plans:
	uv run --package api python apps/api/scripts/create_paystack_plans.py

drop-db:
	docker compose down -v

clean-notebook-outputs:
	jupyter nbconvert --clear-output --inplace notebooks/*/*.ipynb

verify-migrations-to-head-sql:
	docker compose exec api alembic -c ../alembic.ini upgrade head --sql

migrate-to-head:
	docker compose exec api alembic -c ../alembic.ini upgrade head

verify-prod-migrations-to-head-sql:
	docker compose -f docker-compose.prod.yml exec api alembic -c ../alembic.ini upgrade head --sql

migrate-prod-to-head:
	docker compose -f docker-compose.prod.yml exec api alembic -c ../alembic.ini upgrade head

restart-prod: # restarts prod without a rebuild, e.g. after editing .env
	docker compose -f docker-compose.prod.yml up -d

restart-prod-build:  # restarts prod with a rebuild, e.g. after editing any VITE_ variable
	docker compose -f docker-compose.prod.yml up -d --build