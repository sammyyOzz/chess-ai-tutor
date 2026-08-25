# Chess AI Tutor

Play chess against Stockfish with an AI tutor sitting beside you. Ask it why a
move was bad, what to play instead, or how the position works — by typing or by
talking to it — and it answers using the real engine evaluation of your game,
not vibes.

![Landing page](apps/client/assets/landing-page.png)

![Playing a game](apps/client/assets/game-play.png)

## What it does

- **Play a full game** against Stockfish at beginner, intermediate or advanced
  strength.
- **Ask the tutor anything** mid-game. It has the position, the move history and
  the engine's own analysis to work from.
- **Move by voice.** "Knight to f3" is transcribed with Whisper and played.
  Voice mode is hands-free: it listens, answers out loud, then listens again.
- **See your mistakes.** Every move is analysed in the background and marked
  good, inaccuracy, mistake or blunder, with accuracy and counts in the sidebar.
- **Take moves back**, and pick up any saved game where you left it.

## How it works

Three agents behind a LangGraph state machine:

| Agent | Job |
| --- | --- |
| **Orchestrator** | Reads the request, decides who handles it, writes the final reply |
| **Move agent** | Turns "castle kingside" into a legal move, or explains why it isn't one |
| **Tutor agent** | Answers chess questions using Stockfish evaluations and game analysis |

Everything else supports those three:

```
apps/api/                 FastAPI backend
  src/api/agents/         The three agents, their prompts, and the graph
  src/api/services/       Chess rules, Stockfish, blunder analysis, caching
  src/api/api/routes/     auth, games, chat, analysis
  src/api/tasks/          Celery worker that analyses moves in the background
apps/client/              React + Vite frontend
notebooks/                Prototypes the agents grew out of
```

Postgres stores users and games. Redis is both the Celery broker and the cache
for move analysis. Replies stream to the browser over SSE, so you watch the
agents think rather than waiting on a spinner.

## Running it

You need Docker, and an OpenAI API key.

```bash
git clone <this repo>
cd chess-ai-tutor
cp env.example .env
```

Open `.env` and fill in at least:

- `OPENAI_API_KEY` — the agents and transcription both use it
- `JWT_SECRET` — any long random string:
  `python -c "import secrets; print(secrets.token_urlsafe(48))"`
- `POSTGRES_PASSWORD` and the matching password inside `DATABASE_URL`

Every other variable has a working default for local development. `env.example`
explains each one.

Then:

```bash
make run
```

- App: http://localhost:5173
- API docs: http://localhost:8000/docs

`make stop` shuts it down. `make drop-db` also deletes the database volume.

### One-time database setup

**There are no migration files in the repo yet**, so a fresh database has no
`users` or `games` tables and registering will fail until you create them.
Generate the first migration once, from a machine with the stack running:

```bash
docker compose exec api alembic -c /app/apps/api/alembic.ini revision \
  --autogenerate -m "users and games"
docker compose exec api alembic -c /app/apps/api/alembic.ini upgrade head
```

Commit the generated file in `apps/api/alembic/versions/` so nobody else has to
do this. After that, `alembic upgrade head` is all a new environment needs.

> If you are working on a database that predates this and alembic reports
> `Can't locate revision identified by ...`, its `alembic_version` row points at
> a migration that was never committed. Clear that row
> (`DELETE FROM alembic_version;`) before generating, then check the result
> against a fresh database before trusting it.

### Running the frontend outside Docker

```bash
cd apps/client
cp .env.example .env
yarn install
yarn dev
```

The API still needs to be up — either through `docker compose up api` or
directly.

## Configuration worth knowing

| Variable | Why you'd change it |
| --- | --- |
| `CORS_ORIGINS` | Comma-separated. Add your deployed frontend URL before going live |
| `JWT_EXPIRE_MINUTES` | Session length, one week by default |
| `STOCKFISH_PATH` | The API image installs Stockfish at `/usr/games/stockfish` |
| `LANGSMITH_*` | Optional agent tracing; leave blank to run without it |

## Notes on the current state

This is pre-1.0 and a few things are deliberately unfinished:

- No migrations are committed yet (see above).
- No automated tests and no CI.
- The client image runs the Vite dev server, not a production build.
- AI difficulty is stored per browser rather than on the game row, because that
  would need a migration.
- Games have no clock, you always play white, and pawns always promote to a
  queen.

[`documentation/MVP-TODO.md`](documentation/MVP-TODO.md) tracks the full list.

## License

See [LICENSE](LICENSE).
