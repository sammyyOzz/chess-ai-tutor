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

Free accounts get the whole game and a monthly allowance of tutor messages;
Pro lifts the limits. See [Plans](#plans) below.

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
  src/api/services/       Chess rules, Stockfish, blunder analysis, caching,
                          plan limits and Paystack billing
  src/api/api/routes/     auth, games, chat, analysis, billing, admin
  src/api/tasks/          Celery worker that analyses moves in the background
apps/client/              React + Vite frontend players use
apps/admin/               React + Vite operations panel (same stack, own app)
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
- Admin: http://localhost:5174
- API docs: http://localhost:8000/docs

`make stop` shuts it down. `make drop-db` also deletes the database volume.

An admin account is created on first startup from `ADMIN_EMAIL`,
`ADMIN_USERNAME` and `ADMIN_PASSWORD` in `.env`. Admins bypass every plan limit.
**Change `ADMIN_PASSWORD` before deploying** — it defaults to `password`.

## The admin panel

`apps/admin` is a separate React app on port 5174, built on the same stack as
the client. It signs in with the admin account's email and password through the
ordinary `/auth/login`, then requires the admin role — there is no sign-up, and
a player's own credentials are refused. Every route it reads lives under
`/api/v1/admin` and is guarded by `get_current_admin`.

- **Dashboard** — MRR, users, paying subscribers, games, revenue and this
  month's tutor usage, with daily trends and all-time breakdowns.
- **Users** — search, filter and sort every account; open one to see its
  subscription, its live allowance counters, its games and its payments, and to
  disable it, change its role, or grant and revoke Pro by hand.
- **Games** — every game with its derived result, filterable by status,
  difficulty and player; open one to step through the moves on a board.
- **Revenue** — every Paystack transaction, with the totals reflecting whatever
  filter produced them.
- **System** — whether Postgres, Redis, the Celery workers and Stockfish are
  answering, which integrations are configured, and the plan limits and
  difficulty ladder read live from the API.

Two things it needs from `.env`, both already in `env.example`:

- `ADMIN_EMAIL` must be set, or no admin account exists and nobody can sign in.
- `CORS_ORIGINS` must include `http://localhost:5174` (or the deployed admin
  origin) — the admin is a different origin from the client and the API rejects
  it otherwise.

## Plans

| | Free | Pro |
| --- | --- | --- |
| Games, all six strengths | Unlimited | Unlimited |
| Hints, click-to-move, take-backs | Yes | Yes |
| Tutor messages | 50 a month | Unlimited |
| Voice turns | 5 a month | Unlimited |
| Blunder detection | Yes | Yes, deeper search |
| Saved games | 10 | Unlimited |

Pro is **$7 a month** or **$19 a quarter**, charged through Paystack. Both plans
use the same models and the same engine — what Pro buys is volume and depth on
the parts that cost real money to serve.

The limits live in one file, `apps/api/src/api/services/entitlements.py`, which
is also what the pricing page reads, so the enforced numbers and the advertised
ones cannot drift apart.

Billing is off until `PAYSTACK_SECRET_KEY` is set: everyone stays on free and
the pricing page says checkout is not switched on.
[documentation/BILLING.md](documentation/BILLING.md) has the Paystack setup —
creating the plans, the webhook, and what happens on a renewal or a cancel.

## Deploying

[documentation/DEPLOYMENT.md](documentation/DEPLOYMENT.md) takes it from a
clean server to a live site: a $5 VPS, the Namecheap DNS records, HTTPS,
backups, and how to ship a change afterwards. It runs
[`docker-compose.prod.yml`](docker-compose.prod.yml) and the
[`Caddyfile`](Caddyfile), both in the repo root. To share the server with other sites
behind one front proxy, it also covers
[`docker-compose.shared-proxy.yml`](docker-compose.shared-proxy.yml) and
[`Caddyfile.shared-proxy`](Caddyfile.shared-proxy).

Compose runs the development images: Vite's dev server and the API with
`--reload`. All three Dockerfiles also have a production stage — the two
frontends serve their built assets from nginx, and the API's ships runtime
dependencies only:

```bash
docker build -f apps/api/Dockerfile --target production -t chess-api .
docker build apps/client --target production \
  --build-arg VITE_API_URL=https://your-api/api/v1 \
  --build-arg VITE_GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com \
  --build-arg VITE_SITE_URL=https://your-site \
  -t chess-client .
docker build apps/admin --target production \
  --build-arg VITE_API_URL=https://your-api/api/v1 \
  -t chess-admin .
```

`VITE_API_URL`, `VITE_GOOGLE_CLIENT_ID` and `VITE_SITE_URL` are build arguments
for the frontends because Vite inlines them into the bundle; they cannot be
supplied at run time. The admin only needs `VITE_API_URL` — it has no Google
sign-in and nothing to put in a link preview.

`VITE_SITE_URL` is the public origin of the frontend, with no trailing slash. It
is baked into the canonical URL, the Open Graph and Twitter link-preview tags
and `sitemap.xml`, all of which need absolute URLs. Set it before going live —
without it the build falls back to `http://localhost:5173`, and shared links
show no preview card.

### Google sign-in

Optional — leave it unconfigured and the app runs with password sign-in only.

Create an OAuth 2.0 **Web application** client at
[console.cloud.google.com](https://console.cloud.google.com) under
*APIs & Services -> Credentials*, add `http://localhost:5173` to its
*Authorised JavaScript origins*, and put the client id in `.env` as both
`GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID`. No client secret is needed: the
browser gets an ID token from Google and the API verifies its signature.

Sign-in and sign-up are the same button. An account is matched by verified
email, so someone who originally registered with a password lands back in that
same account — and their password keeps working.

### The database

Migrations are committed, and the api container runs `alembic upgrade head`
before it starts serving. A fresh clone needs nothing: `make run` builds the
schema on the first boot.

To change the schema, see
[documentation/CHANGING-THE-DATABASE-SCHEMA.md](documentation/CHANGING-THE-DATABASE-SCHEMA.md).

### Running the API outside Docker

```bash
docker compose up -d postgres redis   # the API still needs these
docker compose stop api               # free the port
make api
```

`make api` overrides the three settings in `.env` that only make sense inside
the container — the `postgres` and `redis` hostnames, and the log directory,
which the container writes to as root. It reloads on code changes, and
`API_PORT=8001 make api` moves it off 8000.

You also need Stockfish installed locally, with `STOCKFISH_PATH` pointing at
it: `/usr/games/stockfish` on Debian/Ubuntu (`apt install stockfish`),
`/opt/homebrew/bin/stockfish` on a Mac with Homebrew.

### Running the tests

```bash
docker compose up -d postgres         # the suite needs a real postgres
make test
```

They run against a separate `chess_test` database, never your development one.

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
