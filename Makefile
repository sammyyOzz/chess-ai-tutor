run:
	uv sync
	docker compose up --build

stop:
	docker compose down

drop-db:
	docker compose down -v

clean-notebook-outputs:
	jupyter nbconvert --clear-output --inplace notebooks/*/*.ipynb