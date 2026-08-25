run:
	uv sync
	docker compose up --build

stop:
	docker compose down

# Needs postgres up (`make run`, or `docker compose up -d postgres`). Runs
# against a separate chess_test database, never the development one.
test:
	cd apps/api && uv run --package api pytest

drop-db:
	docker compose down -v

clean-notebook-outputs:
	jupyter nbconvert --clear-output --inplace notebooks/*/*.ipynb