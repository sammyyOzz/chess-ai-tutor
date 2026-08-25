# Fixing the database migrations

Step-by-step fix for item #1 in [MVP-TODO.md](MVP-TODO.md) — the missing
Alembic migrations that stop a fresh clone from creating its database.

Written 2026-08-25 against the repo as it stands today.

## Before you start

Two facts about the current state, both checked today, that change how the
todo file describes this job.

**The database is already empty.** Not just missing the `alembic_version`
row — `chess_db` has no tables at all:

```
$ docker compose exec postgres psql -U chess -d chess_db -c '\dt'
Did not find any relations.
```

So the `postgres_data` volume that MVP-TODO.md describes as holding the only
copy of the schema is gone. There is no stale `alembic_version` row to clear,
and dropping the volume costs you nothing. Autogenerating against an empty
database is exactly the case you want, so this is now the easy path.

**Run Alembic inside the api container, never on the host.** Three reasons:

- `core/logging.py` hardcodes `LOG_DIR = "/app/logs"`, so importing the app
  outside the container raises `PermissionError` (MVP-TODO item #5).
- `core/config.py` reads `.env` with pydantic's default "reject unknown keys",
  so the extra keys in your `.env` make it refuse to start (also item #5).
- The `postgres` service publishes no host port, so the `postgres:5432` host in
  `DATABASE_URL` only resolves inside the compose network.

`alembic/env.py` itself is fine as written — `alembic current` runs cleanly in
the container today.

**Prerequisite:** the stack is up (`make run`) for steps 1–3.

---

## Step 1 — Make generated migrations land on the host

The api service mounts only `./apps/api/src`. A migration generated in the
container writes to `/app/apps/api/alembic/versions/`, which is baked into the
image — the file would be invisible on your host and lost on the next rebuild.

Add the alembic directory to the api service's volumes in
`docker-compose.yml`:

```yaml
  api:
    volumes:
      - ./apps/api/src:/app/apps/api/src
      - ./apps/api/alembic:/app/apps/api/alembic   # <- add this line
      - ./logs:/app/logs
```

Apply it:

```bash
docker compose up -d api
```

**Verify:** `docker compose exec api ls /app/apps/api/alembic` lists `env.py`.

> **Alternative:** if you would rather not change the mounts, skip this step and
> copy the file out by hand after step 2:
>
> ```bash
> docker compose cp api:/app/apps/api/alembic/versions/<file> apps/api/alembic/versions/
> ```

## Step 2 — Generate the migration

```bash
docker compose exec api alembic -c ../alembic.ini revision --autogenerate -m "users and games"
```

`-c ../alembic.ini` is required: the container's working directory is
`/app/apps/api/src`, one level below the ini file.

The api service runs as `user: root`, so the new file arrives root-owned on
your host. Hand it back from inside the container, which needs no sudo:

```bash
docker compose exec api chown $(id -u):$(id -g) /app/apps/api/alembic/versions/*.py
```

**Verify:** `ls apps/api/alembic/versions/` shows one `*_users_and_games.py`.

## Step 3 — Read the generated file before trusting it

Open the new file and check three things:

1. **Both tables exist** — `users` and `games`, with the foreign key
   `games.user_id → users.id` and unique indexes on `users.email` and
   `users.username`.

2. **The `userrole` enum is dropped on the way down.** `User.role` is a
   SQLAlchemy `Enum`, so `upgrade()` creates a Postgres type named `userrole`.
   Autogenerate often leaves the matching drop out of `downgrade()`, which makes
   the migration non-reversible. If it is missing, add it after the
   `drop_table("users")` call:

   ```python
   sa.Enum(name="userrole").drop(op.get_bind())
   ```

3. **`move_history` has no server default.** This is correct — `default=list`
   on the model is a Python-side default and should not appear in the schema.

## Step 4 — Wire migrations into startup and fix `depends_on`

Nothing applies the migration on a fresh machine yet, and the api service does
not wait for postgres. Both are fixed in `docker-compose.yml`.

A plain `depends_on: [postgres]` — what MVP-TODO.md asks for — waits only for
the container to *exist*, not to accept connections. The startup migration
would then race the database on a cold boot and crash the api. Gate it on a
healthcheck instead:

```yaml
  api:
    command: >
      sh -c "alembic -c ../alembic.ini upgrade head &&
             uvicorn api.app:app --host 0.0.0.0 --port 8000 --reload"
    depends_on:
      redis:
        condition: service_started
      postgres:
        condition: service_healthy

  postgres:
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}"]
      interval: 5s
      timeout: 5s
      retries: 10
```

The `$$` is not a typo — it escapes the variable so compose passes it through
for the container's shell to expand at runtime.

## Step 5 — Prove it builds the schema from nothing

This is the step that actually closes the item: the schema has to come up on a
machine that has never seen this project.

```bash
make drop-db && make run
```

Safe to run today — the volume holds nothing.

**Verify**, once the stack is up:

```bash
docker compose logs api | grep "Running upgrade"          # migration ran before uvicorn
docker compose exec postgres psql -U chess -d chess_db -c '\dt'
```

The second command should list `users`, `games` and `alembic_version`. Then
open the app, press **Sign up**, and confirm it succeeds.

> To test the migration on its own before doing step 4, run `make run` and then
> apply it by hand: `docker compose exec api alembic -c ../alembic.ini upgrade head`

## Step 6 — Commit

The last migration was generated and never committed, which is how the project
got here. Do not skip this.

```bash
git add apps/api/alembic/versions/ docker-compose.yml
git commit -m "feat: commit the initial users and games migration"
```

**Verify:** `git status` is clean and `git show --stat HEAD` lists the
migration file.

## Step 7 — Update the todo file

In [MVP-TODO.md](MVP-TODO.md):

- Mark item #1 done and remove the paragraph about the surviving
  `postgres_data` volume — it is no longer true.
- Note that two blocked items are now unblocked: per-game AI difficulty (needs
  a column on the game row instead of `localStorage`) and redo surviving a
  reload.
- Update the counts in "Where things stand".

---

## Checklist

- [ ] `./apps/api/alembic` mounted into the api service
- [ ] Migration generated and owned by your user
- [ ] `userrole` enum dropped in `downgrade()`
- [ ] `command:` runs `alembic upgrade head` before uvicorn
- [ ] `postgres` healthcheck added; api `depends_on` uses `service_healthy`
- [ ] `make drop-db && make run` builds the schema from an empty volume
- [ ] Sign up works on a fresh database
- [ ] Migration file committed
- [ ] MVP-TODO.md updated

## Out of scope, worth doing separately

- `celery_worker` has no `postgres` in `depends_on` either. Add it if the
  worker touches the database — worth tracing.
- MVP-TODO item #5 (configurable `LOG_DIR`, `extra="ignore"` in the settings
  config) is what would let you run Alembic on the host without the container
  round-trip.
