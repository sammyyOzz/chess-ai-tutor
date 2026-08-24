# API

FastAPI backend for Chess AI Tutor: auth, game persistence, the Stockfish
endpoints, and the three-agent tutor behind a LangGraph state machine.

Setup, environment variables and how to run the stack live in the
[root README](../../README.md). Interactive API docs are at
http://localhost:8000/docs once it is up.

```
src/api/
  agents/      the three agents, their YAML prompts, and the graph wiring
  api/         routes, request/response models, auth dependency, rate limiting
  services/    chess rules, Stockfish, blunder analysis, Redis caching
  models/      SQLAlchemy models
  tasks/       Celery worker for background move analysis
  core/        config, database, redis, logging
alembic/       migrations (see the root README — none committed yet)
```
