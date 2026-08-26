# MVP checklist — cleared

First written 2026-08-24 after reading through `apps/api` and `apps/client`,
when eighteen things stood between this and an MVP. **Last updated 2026-08-25**,
when the last of them was finished.

## Where things stand

All eighteen original items are done. The app does the whole loop a player
expects: sign up, start a game at a chosen strength, play by
dragging or clicking, see legal moves highlighted, ask the tutor questions by
text or voice, take moves back and replay them, scrub through the move list to
review any position, see the game end properly, and see which of your moves
the engine thought were mistakes.

**The original list is finished.** Migrations landed on 25 Aug (#1), so a
fresh clone builds its own database; difficulty and the redo stack moved onto
the game row; `/health`, 53 tests and CI followed; moves are no longer saved
blind; and both images now have a real production stage. What is left is the
polish in "Can wait" below — nothing on that list stops this being deployed.

How the migration setup was fixed is written up in
[FIXING-DB-MIGRATIONS.md](FIXING-DB-MIGRATIONS.md); how to change the schema
from here is in
[CHANGING-THE-DATABASE-SCHEMA.md](CHANGING-THE-DATABASE-SCHEMA.md).

---

## Done since the first pass

The original numbering, for anyone cross-referencing an older copy:

| # | What it was | Now |
| --- | --- | --- |
| 1 | No committed migrations — a fresh clone could not create its database | Initial migration committed, applied on api startup, api waits for a healthy postgres |
| 2 | Production build failed on a bad compiler option | Builds clean |
| 3 | No route guard — logged-out users hit a forever spinner | `ProtectedRoute` / `PublicOnlyRoute`, login returns you where you were headed |
| 4 | Expired tokens froze the app | One `apiFetch` turns any 401 into a clean logout; sessions last a week |
| 5 | The API only ran inside Docker | `make api` runs it on the host; the OpenAI clients take their key from the settings instead of the ambient environment |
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
| 15 | The client image was a dev server | Multi-stage: compose targets `dev`, the default stage serves the build from nginx. 1.17GB to 49.7MB |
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
- **The Celery worker did not autoreload.** celery dropped `--autoreload` in
  4.0, so the worker kept running whatever code it started with while the api
  reloaded around it — you would edit something under `services/` and quietly
  test the old version. `watchmedo` now restarts it on any `.py` change. It is
  dev-only tooling, so the api image gained a dev/production split rather than
  carrying it into the runtime dependencies.
- **Both OpenAI clients read the key from the ambient environment.**
  `OpenAI()` with no arguments reads `os.environ` directly, which compose
  happened to satisfy and a host process did not, so importing the app outside
  Docker died in `agents.py`. They take it from the settings now.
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

- **The landing page claimed things that were not true.** "50,000+ players",
  "2M+ games" and "15,000+ tournaments joined" in the hero, the stats bar and
  the sign-in aside; app store buttons for mobile apps that do not exist; and
  dead `href="#"` links in the footer and nav. The numbers are now capability
  facts drawn from the code, unbuilt features (tournaments, leaderboards,
  puzzles, mobile apps) carry a *Coming soon* label, and every remaining link
  goes somewhere real. The landing preview was rebuilt from the real game
  screen — same panels, same board colours, `∞` where the clock would be —
  rather than inventing ratings, timers and an evaluation bar the app has
  never had.

**Not fixed, worth knowing:**

- **The tests are API-only.** `apps/api/tests` covers the server, but nothing
  covers the client, where the trickier state lives — the redo stack, the
  resync after a refused save, the review cursor. That needs a test runner the
  project does not have yet (vitest and a DOM), so those paths are still
  verified by hand in a browser.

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
- **`notebooks/`** still holds the prototype agents, now duplicated in
  `apps/api`. Worth deleting or clearly marking as history.

---

## Suggested order

Nothing here blocks a deploy. In rough order of how much they would embarrass
you:

1. **Client tests.** The trickiest state in the app is now in the browser and
   none of it is covered.
2. **Root-owned logs**, which is also what forces `make api` to use its own
   log directory.
3. The rest of "Can wait".
