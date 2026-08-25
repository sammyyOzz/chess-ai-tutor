# What's left before this can be an MVP

First written 2026-08-24 after reading through `apps/api` and `apps/client`.
**Last updated 2026-08-25.**

## Where things stand

Sixteen of the eighteen original items are done. The app now does the whole
loop a player expects: sign up, start a game at a chosen strength, play by
dragging or clicking, see legal moves highlighted, ask the tutor questions by
text or voice, take moves back and replay them, scrub through the move list to
review any position, see the game end properly, and see which of your moves
the engine thought were mistakes.

**Nothing is blocking any more.** Migrations landed on 25 Aug (#1), so a fresh
clone now builds its own database and the project can be deployed or handed to
someone else. Difficulty and the redo stack moved onto the game row the same
day, and `/health`, 53 tests and CI landed after them. Moves are no longer
saved blind. Two items remain, both operations work.

How the migration setup was fixed is written up in
[FIXING-DB-MIGRATIONS.md](FIXING-DB-MIGRATIONS.md); how to change the schema
from here is in
[CHANGING-THE-DATABASE-SCHEMA.md](CHANGING-THE-DATABASE-SCHEMA.md).

---

## Still open

### 5. The API only runs inside Docker — mostly fixed

Both fixes this item asked for landed on 25 Aug, because the tests in #14 could
not run without them: `LOG_DIR` now falls back to a relative path when `/app`
does not exist, and the settings ignore the `.env` keys that belong to postgres,
the client and LangSmith. The app imports and the test suite runs on the host.

What is left is smaller: actually *serving* from the host still needs
`STOCKFISH_PATH` pointing at a local binary, and `REDIS_HOST=localhost`. Both
are already documented in `env.example`; nobody has run it that way end to end.

**To do:** run `uvicorn` on the host once, and write down whatever it needs.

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
| 11 | Undo was built but disabled | Takes back a full turn, and **redo** replays one — now from `games.undone_moves`, so it survives a reload |
| 12 | Stockfish always at full strength | Beginner / intermediate / advanced, stored on the game row rather than per browser |
| 14 | No health endpoint, no tests, no CI | `GET /health`, 53 tests, and a GitHub Action running both suites |
| 13 | Moves were saved blind | Saves are awaited; a refusal toasts and pulls the board back in step with the server |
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
- **The computer-move effect had no error handling.** A failed call to the
  engine left `isComputerMoveLoading` true forever, so the board froze on the
  engine's turn with a spinner and no way back. Found while making saves
  reliable, since that path can now fail in more places; it now has a
  try/finally.
- **Difficulty and redo were client-side because a column needed a migration.**
  Both moved to the game row once migrations worked: difficulty is set when the
  game is created and patched when it changes, and undo now parks the taken-back
  move in `games.undone_moves` for `POST /games/{id}/redo` to replay. Verified
  in the browser with `localStorage` emptied, which is the case that was
  silently broken — the panel showed a level the engine was not playing at.
- **The initial migration could not be re-run.** `downgrade()` dropped the
  `users` table but not the `userrole` enum type it created, so
  `downgrade base` then `upgrade head` failed the second time with
  `type "userrole" already exists`. Autogenerate never emits the drop. Fixed by
  amending that migration's `downgrade()` — safe because `upgrade()` and the
  revision id were untouched, so applied databases still match the file.

**Not fixed, worth knowing:**

- **The tests are API-only.** `apps/api/tests` covers the server, but nothing
  covers the client, where the trickier state lives — the redo stack, the
  resync after a refused save, the review cursor. That needs a test runner the
  project does not have yet (vitest and a DOM), so those paths are still
  verified by hand in a browser.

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

1. **Production client image (#15)** — the last thing between this and a
   deploy.
2. The rest of **local dev without Docker (#5)**.
3. Then the polish in "Can wait", starting with the untrue landing-page claims.
