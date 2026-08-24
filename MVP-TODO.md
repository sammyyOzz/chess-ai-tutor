# What's left before this can be an MVP

Written 2026-08-24, after reading through `apps/api` and `apps/client`.
**Updated 2026-08-24:** items 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 16, 17 and 18 are
done — see the ✅ markers below. Items 1, 5, 13, 14 and 15 are still open.

## Short version

The interesting parts are done. You have a working chess game against Stockfish, a
three-agent tutor (orchestrator, move agent, tutor agent) that streams its thinking,
voice input with Whisper, spoken replies, game saving, and a landing page.

What's missing is the boring stuff that stands between "works on my machine" and
"a stranger can sign up and play". Right now a fresh install does not start, the
production build does not compile, and the AI endpoints are open to anyone on the
internet with your OpenAI key paying the bill.

Below, three groups: **blockers** (nothing works without these), **before launch**
(it works but you'll regret shipping without these), and **can wait**.

---

## Blockers — a new user cannot use the app at all today

### 1. There are no database migrations

`apps/api/alembic/versions/` is empty, and nothing calls `Base.metadata.create_all`.
Alembic is set up (`alembic.ini`, `alembic/env.py` both look fine) but no migration
was ever generated.

So on a fresh machine: `make run` starts everything, you hit "Sign up", and the API
crashes because the `users` and `games` tables don't exist.

**Why the dev machine still works.** A migration *was* generated and applied on
1 Jul — the live database has an `alembic_version` row reading `6dbfaae0bbe5`, plus
populated `users` and `games` tables. That migration file was never committed to git
and is no longer on disk. The tables survive only because `postgres_data` is a named
Docker volume that outlives `docker compose down`. Running `make drop-db`
(`docker compose down -v`) would delete the volume and leave no way to rebuild the
schema.

The live schema does match the current models exactly (columns, types, the unique
index on `email`, the unique constraint on `username`, the `games.user_id` foreign
key), so autogenerating now will produce a correct migration rather than a drifted one.

**To do:**
- Clear the stale `alembic_version` row, which points at a revision that no longer exists.
- Generate the first migration: `alembic revision --autogenerate -m "users and games"`
  and **commit it**.
- Verify it against an empty volume — `make drop-db` then `make run` — so you know it
  builds the schema from nothing.
- Run migrations automatically on API startup, or add a step to the Makefile.
- Add `postgres` to the API's `depends_on` in `docker-compose.yml` (it currently only
  waits for `redis`).

### 2. ✅ The frontend production build fails

`apps/client/tsconfig.json:19` sets `"ignoreDeprecations": "6.0"`, which the installed
TypeScript 5.9 rejects. `yarn build` dies immediately:

```
tsconfig.json(19,27): error TS5103: Invalid value for '--ignoreDeprecations'.
```

Once that line is removed, only two small errors remain, both unused imports:
- `src/App.tsx:1` — `Navigate` is imported but never used
- `src/components/ui/input.tsx:5` — `Input` declared but never read

**To do:** delete the `ignoreDeprecations` line, fix the two unused imports, confirm
`yarn build` produces a `dist/`.

### 3. ✅ Logged-out users get stuck on a loading spinner forever

There is no route guard. `App.tsx` renders `/game` and `/game/:id` to anyone.
`GameLayout` decides what to show: if there is no user, it renders `<LoadingScreen />`
and never stops.

So if someone clicks "Start playing" on your landing page without an account, they
watch a spinning chess pawn forever. The landing page hero and CTA both link straight
to `/game`, so this is the most likely first experience a new visitor has.

The same thing happens when a token expires (see below).

**To do:** add a `ProtectedRoute` wrapper that redirects to `/login` when there's no
user and loading has finished. The `Navigate` import in `App.tsx:1` suggests this was
already half-planned.

### 4. ✅ Expired or bad tokens leave the app dead

Two things combine here:

- Tokens last 60 minutes (`apps/api/src/api/utils/auth.py:13`) and there is no refresh.
- `auth-context.tsx:21-36` wraps an `async` call in a `try/catch`, which does not
  catch anything. When `/auth/me` fails, the error escapes, the user stays `null`,
  and the "log out and redirect" cleanup never runs.

Result: an hour into a session, every request starts failing and the app freezes on
the loading screen. Reloading doesn't help — the dead token is still in localStorage.

**To do:**
- `await` the call inside a proper `try/catch`, clear the token, redirect to `/login`.
- Handle 401 responses in one place in `api.ts` so any expired-token response logs the
  user out cleanly.
- Consider a longer token life (a day or a week) plus refresh, so people aren't kicked
  out mid-game.

### 5. The API only runs inside Docker

Two hardcoded things break local development:

- `core/logging.py:5` sets `LOG_DIR = "/app/logs"`. That path only exists in the
  container. Outside it, importing the app raises `PermissionError: /app`.
- `core/config.py:32` reads `.env` with pydantic's default "reject unknown keys".
  Your `.env` has `POSTGRES_USER`, `LANGSMITH_*`, `VITE_API_URL` and others that the
  `Config` class doesn't declare, so it throws 8 validation errors and refuses to start.

**To do:**
- Make the log directory configurable, defaulting to something relative like `./logs`.
- Add `extra="ignore"` to `SettingsConfigDict`.

### 6. ✅ A new developer can't fill in the config

`env.example` lists three keys. The app needs at least twelve:

```
OPENAI_API_KEY, GOOGLE_API_KEY, GROQ_API_KEY, STOCKFISH_PATH,
REDIS_HOST, REDIS_PORT, JWT_SECRET, DATABASE_URL,
POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB, VITE_API_URL
```

Also, `apps/client` has no `.env` of its own. Running `yarn dev` outside Docker leaves
`VITE_API_URL` undefined, so every API call goes to `undefined/auth/login`.

**To do:** update `env.example` with all the keys, and add `apps/client/.env.example`.

---

## Before launch — it works, but don't ship without these

### 7. ✅ The AI endpoints have no login check

`/agent/text-chat`, `/agent/audio-chat` and `/analyze/{game_id}` do not require a
logged-in user. Anyone who finds your URL can run GPT-4.1 calls, Whisper transcription,
and Stockfish analysis on your account, for free, forever.

`/analyze/{game_id}` also never checks that the game belongs to the caller.

**To do:** add `current_user: User = Depends(get_current_user)` to all three, and check
game ownership in the analyze route. Add basic rate limiting per user while you're there
— the tutor endpoints are the expensive ones.

### 8. ✅ Login and register hand back the password hash

`routes/auth.py:40` and `:54` return the whole SQLAlchemy `User` object. There is even
a `# TODO` on line 52 about it. The response includes `hashed_password`.

Nobody can reverse a bcrypt hash quickly, but sending it to the browser is free
information for an attacker and will fail any security review.

**To do:** return a Pydantic response model with just `id`, `email`, `username`, `role`,
`created_at` — the shape `/auth/me` already uses.

### 9. ✅ CORS is hardcoded to localhost

`app.py:23` allows only `http://localhost:5173`. The moment you deploy, the frontend
can't talk to the backend.

**To do:** read allowed origins from an environment variable.

### 10. ✅ Games never actually end

`endGame()` exists in `api/game.ts:71` and the backend `PATCH /games/{id}` works, but
nothing in the UI ever calls it. `chess-context.tsx:116` checks `game.isGameOver()`
only to stop the computer from moving — it shows nothing to the player.

So checkmate happens and… nothing. No message, no "you won", no new game prompt. The
game sits in the database as `active` forever, and it keeps showing up under
"In Progress" on the start screen.

**To do:** detect checkmate, stalemate and draw; show a result panel; call `endGame`
with `completed`.

### 11. ✅ Undo is built but disabled

`POST /games/{id}/undo` works on the backend. `undoMove()` exists in the client API
file. But the button in `pages/game/index.tsx` is hardcoded `disabled` with the title
"Undo is not available yet".

For a *tutoring* app, taking a move back is close to essential — it's how you try the
line the tutor just suggested.

**To do:** wire the button up. Note it needs to undo two moves (yours and the
computer's reply) to be useful.

### 12. ✅ Stockfish plays at full strength

`services/chess.py:48` runs at depth 15 with no skill limit. That's far stronger than
any beginner, and beginners are the audience for a tutor. Every game is a loss in
under 30 moves.

**To do:** add a difficulty setting. `stockfish` supports `set_skill_level()` and
`set_elo_rating()`. Even three fixed levels (easy / medium / hard) on the "New game"
screen would do. The Settings button in the AI rail is already there, disabled.

### 13. Moves are saved blind

`saveMove()` in `api/game.ts:52` fires the request and ignores the result entirely —
no `await`, no error check. If the save fails (expired token, server down, illegal
move rejected with a 409), the board keeps going and the database silently falls behind.

Reload the page and moves are gone.

**To do:** check the response, show a toast on failure, and decide what to do when the
server rejects a move the local board accepted.

### 14. No health endpoint, no tests, no CI

There is no `/health` route, so nothing can tell whether the API is up. There are no
tests anywhere in the repo, and no `.github/` directory.

**To do (minimum):**
- Add `GET /health` that pings Postgres and Redis.
- Add a handful of tests around the parts most likely to break quietly: move validation
  in `services/game.py`, the auth flow, and the blunder classification thresholds in
  `services/analysis.py`.
- A GitHub Action that runs the client build and the Python tests.

### 15. The client Docker image is a dev server

`apps/client/Dockerfile` ends with `CMD ["yarn", "dev"]`. That's Vite's development
server — slow, unminified, and not meant to face the internet.

**To do:** multi-stage build — `yarn build`, then serve `dist/` with nginx or Caddy.
(Blocked on #2, the build has to work first.)

### 16. ✅ The README is from a different project

The root `README.md` is still the AI Engineering Bootcamp template, complete with
Streamlit instructions and someone else's contact details. `apps/api/README.md` is
empty.

**To do:** write a real README — what the app is, how to set up `.env`, how to run
migrations, how to start it, and a screenshot. You already have images in
`apps/client/assets/`.

### 17. ✅ Analysis is computed but never shown

The Celery worker analyzes every move, classifies blunders and mistakes, and caches the
result in Redis. The tutor agent can read it through a tool — but the player never sees
it. `StatsPanel` in `game-panels.tsx:126` is honest about it: every value is a dash,
with the tooltip "Move analysis is not surfaced to the client yet".

That analysis is the most distinctive thing this app does. Right now it's invisible.

**To do:** add `GET /analyze/{game_id}` to read the cached result, and show it — a
blunder/mistake count in the stats panel, or coloured dots next to moves in the move list.

### 18. ✅ The game screen doesn't work on phones

`pages/game/index.tsx` uses two fixed 230px side rails plus a chat sidebar, inside
`h-[calc(100vh-75px)] overflow-hidden`, with no breakpoints. On a phone the board is
squeezed to nothing. The landing page and auth pages *are* responsive, which makes the
contrast worse — people arrive on mobile and hit a wall.

**To do:** collapse the rails into a bottom sheet or tabs below `lg`.

---

## Can wait

- **Password reset and email verification.** Real products need them; a first MVP can
  live without them.
- **Promotion picker.** Pawns always become queens (`chess-context.tsx:166`). Fine 95%
  of the time.
- **Choosing your colour.** You're always white.
- **Voice history bug.** `routes/chat.py:59` declares `game_history: list[str] = []`
  without `Form(...)`, so the client's JSON string arrives unparsed as a single list
  item. The tutor sees garbled history during voice chat but still has the FEN, so it
  mostly copes.
- **Root-owned logs.** `docker-compose.yml` runs the API as `user: root` to get around
  a volume permission problem, which defeats the non-root user the Dockerfile carefully
  creates. Fix with correct volume ownership.
- **Dead landing page links.** Footer links and the "download" button go to `#`.
- **"Join 50,000+ players worldwide"** in `auth-layout.tsx` is not true yet.
- **Notebooks folder.** `notebooks/` holds the prototype versions of the agents, now
  duplicated in `apps/api`. Worth deleting or clearly marking as history.

---

## What is left

Five items remain, all deliberately out of the last pass:

- **#1 migrations** — the biggest one. Nothing else can be deployed cleanly
  without it, and #12's difficulty setting is stuck in localStorage until it
  lands.
- **#5 API only runs inside Docker** — hardcoded `/app/logs` and the strict
  config.
- **#13 moves are saved blind** — `saveMove` still ignores its response.
- **#14 no health endpoint, no tests, no CI.**
- **#15 client Docker image is a dev server.**

Also noted while working: the voice-chat `game_history` parsing bug from the
"can wait" list was fixed in passing, since the endpoint signature was already
being changed for #7.

## Suggested order (original)

**Week 1 — make it run.**
Migrations (#1), build (#2), route guard (#3), token handling (#4), local dev (#5),
env example (#6). At the end of this, a stranger can clone, run, sign up, and play.

**Week 2 — make it safe to expose.**
Auth on AI endpoints (#7), stop leaking the hash (#8), CORS from env (#9), health
endpoint and a few tests (#14), production client image (#15).

**Week 3 — make it feel finished.**
Game-over handling (#10), undo (#11), difficulty (#12), reliable move saving (#13),
show the analysis (#17), README (#16).

**Week 4 — mobile (#18) and whatever the first users complain about.**

---

## How I checked

- Read every file in `apps/api/src` and `apps/client/src`.
- Ran `yarn build` in `apps/client` — it fails, output quoted above.
- Ran `tsc` with the bad option removed to see what else breaks — two unused imports.
- Imported the FastAPI app and listed its routes to confirm what exists (18 routes,
  no `/health`).
- Confirmed the config crash and the `/app/logs` crash by importing the app from
  outside the container.
- Confirmed the voice-history form-parsing behaviour with a small FastAPI test.
- Listed `alembic/versions/` — empty — and grepped for `create_all` — nothing.
