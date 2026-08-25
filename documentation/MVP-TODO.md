# What's left before this can be an MVP

First written 2026-08-24 after reading through `apps/api` and `apps/client`.
**Last updated 2026-08-25.**

## Where things stand

Fourteen of the eighteen original items are done. The app now does the whole
loop a player expects: sign up, start a game at a chosen strength, play by
dragging or clicking, see legal moves highlighted, ask the tutor questions by
text or voice, take moves back and replay them, scrub through the move list to
review any position, see the game end properly, and see which of your moves
the engine thought were mistakes.

**Nothing is blocking any more.** Migrations landed on 25 Aug (#1), so a fresh
clone now builds its own database and the project can be deployed or handed to
someone else. The four remaining items are quality and operations work, plus
two follow-ups that migrations have just unblocked.

How the migration setup was fixed is written up in
[FIXING-DB-MIGRATIONS.md](FIXING-DB-MIGRATIONS.md); how to change the schema
from here is in
[CHANGING-THE-DATABASE-SCHEMA.md](CHANGING-THE-DATABASE-SCHEMA.md).

---

## Still open

### Unblocked by migrations: difficulty and redo on the game row

Two things were built around the missing schema and can now be done properly.

- **AI difficulty is stored per browser.** It lives in `localStorage` because
  putting it on the game row needed a column. Move it to `games.difficulty` so
  a game keeps its strength across devices and reloads.
- **Redo is lost on reload** for the same reason — the redo stack is client-side
  only.

Both are ordinary column additions now. See
[CHANGING-THE-DATABASE-SCHEMA.md](CHANGING-THE-DATABASE-SCHEMA.md), which walks
through the difficulty column as its worked example.

### 5. The API only runs inside Docker

- `core/logging.py:5` still hardcodes `LOG_DIR = "/app/logs"`. Outside the
  container, importing the app raises `PermissionError: /app`.
- `core/config.py:45` still reads `.env` with pydantic's default "reject
  unknown keys", so the extra keys in your own `.env` (`POSTGRES_USER`,
  `LANGSMITH_*`, `VITE_API_URL`) make it refuse to start with 8 validation
  errors.

**To do:** make the log directory configurable with a relative default, and add
`extra="ignore"` to `SettingsConfigDict`.

### 13. Moves are still saved blind

`saveMove` in `api/game.ts` fires and forgets. It now catches its own failure
and logs it, so a dead token no longer produces an unhandled rejection, but the
player is still told nothing and the board carries on while the database falls
behind. Reload and the moves are gone.

This got easier while adding redo: `postMove` is the same request in awaited
form, already used for replaying moves. Making saves reliable is now mostly a
matter of using it and deciding what to do when the server rejects a move the
local board accepted.

**To do:** await the save, show a toast on failure, and reconcile when the
server disagrees.

### 14. No health endpoint, no tests, no CI

Still nothing. No `/health` route, no test files anywhere, no `.github/`.

Everything in this document was checked by hand against a running stack. That
does not scale, and none of it will catch a regression next month.

**To do (minimum):**
- `GET /health` that pings Postgres and Redis.
- Tests for the parts most likely to break quietly: move validation in
  `services/game.py`, the auth flow, the blunder thresholds in
  `services/analysis.py`, and the analysis cache pruning added for take-backs.
- A GitHub Action running the client build and the Python tests.

### 15. The client Docker image is a dev server

`apps/client/Dockerfile` still ends `CMD ["yarn", "dev"]` — Vite's development
server, unminified and not meant to face the internet. The production build
works now, so this is unblocked.

**To do:** multi-stage build — `yarn build`, then serve `dist/` with nginx or
Caddy.

---

## Done since the first pass

The original numbering, for anyone cross-referencing an older copy:

| # | What it was | Now |
| --- | --- | --- |
| 1 | No committed migrations — a fresh clone could not create its database | Initial migration committed, applied on api startup, api waits for a healthy postgres |
| 2 | Production build failed on a bad compiler option | Builds clean |
| 3 | No route guard — logged-out users hit a forever spinner | `ProtectedRoute` / `PublicOnlyRoute`, login returns you where you were headed |
| 4 | Expired tokens froze the app | One `apiFetch` turns any 401 into a clean logout; sessions last a week |
| 6 | `env.example` listed 3 of ~14 variables | All documented, plus `apps/client/.env.example` |
| 7 | AI endpoints needed no login | Auth, per-user Redis rate limits, and game-ownership checks |
| 8 | Login returned your own password hash | Explicit `UserResponse` |
| 9 | CORS hardcoded to localhost | Reads `CORS_ORIGINS` |
| 10 | Games never ended | Result dialog, game marked completed, finished games still listed |
| 11 | Undo was built but disabled | Takes back a full turn, and **redo** replays one |
| 12 | Stockfish always at full strength | Beginner / intermediate / advanced |
| 16 | README was from a different project | Rewritten for this one |
| 17 | Move analysis was computed but never shown | Accuracy and mistake counts, coloured dots on moves |
| 18 | Game screen unusable below 1024px | Stacks; chat becomes a drawer |

Added after that list was written, on request:

- **Move hints and click-to-move.** Legal destinations are marked when a piece
  is picked up; a game can be played entirely by clicking. Only your own pieces
  respond.
- **Move-list review.** Clicking any move rewinds the board to that position
  for study, without changing the game.
- **A rebuilt loading screen**, and `api.ts` split into per-resource modules.

---

## Found along the way

Things that were not in the original list, recorded so they are not
rediscovered later.

**Fixed:**

- **`src/lib/` was gitignored.** A bare `lib/` inherited from the Python
  template matched `apps/client/src/lib/` at any depth, so `lib/utils.ts` — the
  `cn()` helper every shadcn component imports — had never been committed. The
  committed tree could not build; it only worked here because the file existed
  untracked on disk. `git add -A` skips ignored paths silently, which is why it
  went unnoticed. The rule is now anchored to the repo root.
- **The engine could move for the wrong side.** The computer-move effect read
  whose turn it was from the mutable `Chess` instance but sent the *state* FEN
  to Stockfish. While replaying moves those disagreed, and the engine supplied a
  white move as White's own reply — two moves nobody played were appended to a
  real game. Both now come from the same published position.
- **Analysis ignored take-backs.** The cache is keyed by ply and was only ever
  appended to, so after an undo the stats still counted moves that were no
  longer played, and playing a different line left the old verdict attached to
  the new move — a quiet move inheriting a blunder flag. The worker now prunes
  the cache where it diverges from the game.
- **Voice chat garbled the move history.** `game_history` arrived as one
  unparsed JSON string.
- **The initial migration could not be re-run.** `downgrade()` dropped the
  `users` table but not the `userrole` enum type it created, so
  `downgrade base` then `upgrade head` failed the second time with
  `type "userrole" already exists`. Autogenerate never emits the drop. Fixed by
  amending that migration's `downgrade()` — safe because `upgrade()` and the
  revision id were untouched, so applied databases still match the file.

**Not fixed, worth knowing:**

- **The Celery worker does not autoreload.** The api container runs
  `uvicorn --reload`, but `celery_worker` does not. Anything changed under
  `services/` or `tasks/` needs `docker compose restart celery_worker`, or you
  will be testing old code and not realise it.
- **Screenshotting this app over CDP is flaky.** Unrelated to the app itself,
  but it cost real time here — the page stays responsive while
  `Page.captureScreenshot` times out. Check the DOM before concluding the tab
  has frozen.

---

## Can wait

- **Password reset and email verification.** Real products need them.
- **Promotion picker.** Pawns still always become queens.
- **Choosing your colour.** You are always white; there is no board flip.
- **Root-owned logs.** `docker-compose.yml` still runs the api as `user: root`
  to work around a volume permission problem, defeating the non-root user the
  Dockerfile creates.
- **Dead landing-page links.** Two `href="#"` links in the footer, plus the
  "download" button.
- **"50,000+ players"** appears in `hero-section.tsx` and `stats-bar.tsx`. Not
  true yet, and the sort of thing that is embarrassing on launch day.
- **`notebooks/`** still holds the prototype agents, now duplicated in
  `apps/api`. Worth deleting or clearly marking as history.

---

## Suggested order

1. **Health endpoint and a first handful of tests (#14)** — enough to stop the
   next change breaking something quietly.
2. **Production client image (#15)** and **local dev without Docker (#5)**.
3. **Reliable move saving (#13).**
4. **Difficulty and redo on the game row** — small now that migrations work.
5. Then the polish in "Can wait", starting with the untrue landing-page claims.
