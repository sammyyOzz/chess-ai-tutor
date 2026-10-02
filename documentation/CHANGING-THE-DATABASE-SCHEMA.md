# Changing the database schema

How to add a table or change an existing one, now that migrations work. If
migrations are not set up on your machine yet, start with
[FIXING-DB-MIGRATIONS.md](FIXING-DB-MIGRATIONS.md).

Written 2026-08-25, against Alembic 1.18.5 and Postgres 16.

## The loop

Every schema change is the same five steps. The rest of this document is
detail on the parts that bite.

```
1. Edit the SQLAlchemy model in apps/api/src/api/models/
2. Generate a migration      → docker compose exec api alembic -c ../alembic.ini revision --autogenerate -m "..."
3. Read the generated file   → autogenerate is a first draft, not an answer
4. Apply it                  → docker compose restart api
5. Verify, then commit the model and the migration together
```

Step 5 matters: a model change without its migration is what broke this project
the first time.

**Note on step 4.** The api runs `uvicorn --reload`, so editing a model file
reloads Python — but it does **not** re-run Alembic. Migrations are applied by
the container's start command, so a restart is what applies them:

```bash
docker compose restart api
```

Or apply it without a restart:

```bash
docker compose exec api alembic -c ../alembic.ini upgrade head
```

---

## Adding a new table

### 1. Write the model

Create a file in `apps/api/src/api/models/`, following `game.py`:

```python
from sqlalchemy import Column, String, DateTime, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from datetime import datetime, timezone
import uuid
from api.core.database import Base

class Opening(Base):
  __tablename__ = "openings"

  id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
  name = Column(String, nullable=False)
  created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
```

### 2. Import it in `alembic/env.py` — this is the step people miss

`env.py` imports each model by hand:

```python
from api.models.user import User
from api.models.game import Game
```

Autogenerate compares the database against `Base.metadata`, and a model only
lands in `Base.metadata` when its module is imported. **A new model that is not
imported here is invisible: autogenerate will report "no changes detected" and
happily generate an empty migration.** Add the import:

```python
from api.models.opening import Opening
```

If you also add a relationship pointing at the new model, remember the other
side — a `relationship("Opening")` on `Game` needs `Opening` imported before
SQLAlchemy can resolve the string.

### 3. Generate, review, apply

```bash
docker compose exec api alembic -c ../alembic.ini revision --autogenerate -m "openings table"
docker compose exec api chown $(id -u):$(id -g) /app/apps/api/alembic/versions/*.py
```

The `chown` is needed because the api service runs as `user: root`, so files it
creates on the mounted volume are root-owned. Running it inside the container
avoids needing sudo on the host.

Read the generated file, then:

```bash
docker compose restart api
docker compose exec postgres psql -U chess -d chess_db -c '\d openings'
```

---

## Changing an existing table

Same loop — edit the model, generate, review, apply. What differs is that a
change to a live table can destroy data, so the review step in the middle is
where the real work is.

### What autogenerate detects

- New and dropped tables
- New and dropped columns
- Nullability changes
- Column type changes (`compare_type` defaults to `True` in this version)
- Indexes, unique constraints, foreign keys

### What it does *not* detect

| Change | What happens | What to do |
| --- | --- | --- |
| Renaming a table or column | Emitted as a **drop plus an add** — all data in that column is lost | Replace the pair by hand with `op.alter_column(..., new_column_name=...)` or `op.rename_table(...)` |
| Changing a `server_default` | Silently ignored (`compare_server_default` is `False` here) | Write the `op.alter_column(..., server_default=...)` yourself |
| Adding a value to an enum | Nothing is emitted | See "Enum columns" below |
| `CHECK` constraints | Not compared | Write them by hand |

The rename case is the dangerous one. Autogenerate cannot tell a rename from
"one column deleted, another created", so it guesses wrong every time and the
guess is destructive. Whenever a diff contains a `drop_column` you did not
intend, stop and read it properly.

### Adding a NOT NULL column to a table that has rows

`ALTER TABLE ... ADD COLUMN ... NOT NULL` fails on a non-empty table unless
every existing row gets a value. Two options:

**Give it a server default** — simplest, and right when a sensible default
exists:

```python
op.add_column("games", sa.Column("difficulty", sa.Integer(),
                                 nullable=False, server_default="5"))
```

Note `server_default` is what fills the existing rows. A plain `default=` on
the model is applied by Python on insert and does nothing to rows already
there.

**Or backfill in three steps** when the value has to be computed:

```python
op.add_column("games", sa.Column("difficulty", sa.Integer(), nullable=True))
op.execute("UPDATE games SET difficulty = 5 WHERE difficulty IS NULL")
op.alter_column("games", "difficulty", nullable=False)
```

### Enum columns

`User.role` is a Postgres `ENUM` type named `userrole`. Enum types live outside
the table, which makes them awkward in three ways:

**Adding a value** is not autogenerated. Write it by hand:

```python
op.execute("ALTER TYPE userrole ADD VALUE 'moderator'")
```

On Postgres 16 this works inside a transaction, but the new value cannot be
*used* in the same transaction that adds it — so a migration that adds a value
and then writes rows using it must be split into two migrations.

**Removing a value** is not supported by Postgres at all. You have to create a
new type, move the column to it, and drop the old one.

**Dropping a table that uses one** does not drop the type. See the known issue
below.

---

## Worked example: adding a column

This one is real — it is how `games.difficulty` was added on 25 Aug, in commit
`f34f4c3`. Read that migration alongside this.

**1. Edit `apps/api/src/api/models/game.py`:**

```python
  difficulty = Column(String, nullable=False, server_default="intermediate")
```

`server_default` rather than `default=` because existing rows need a value —
see "Adding a NOT NULL column" above.

**2. Generate:**

```bash
docker compose exec api alembic -c ../alembic.ini revision --autogenerate -m "game difficulty"
docker compose exec api chown $(id -u):$(id -g) /app/apps/api/alembic/versions/*.py
```

**3. Check the generated file** says this, and nothing else:

```python
def upgrade() -> None:
    op.add_column('games', sa.Column('difficulty', sa.String(),
                  server_default='intermediate', nullable=False))

def downgrade() -> None:
    op.drop_column('games', 'difficulty')
```

Confirm `down_revision` is the current head — check with `alembic heads` if you
are not sure.

**4. Apply and verify:**

```bash
docker compose restart api
docker compose exec postgres psql -U chess -d chess_db -c '\d games'
```

The column should show `not null` with a default of
`'intermediate'::character varying`.

**5. Commit the model and the migration in one commit.**

---

## Dropping a table

Drops are destructive: every row in the table is removed, and a downgrade that
recreates the table cannot restore those rows. Before proceeding, confirm that
the data is no longer needed or take a backup/export that can be restored
separately.

**1. Remove the model and its references.** Delete the SQLAlchemy model (or
otherwise remove it from `Base.metadata`), remove its import from
`alembic/env.py`, and remove relationships or application code that refer to
it. If another table has a foreign key to the table being dropped, decide how
that relationship should change first.

**2. Generate and review the migration.**

```bash
docker compose exec api alembic -c ../alembic.ini revision --autogenerate -m "drop old table"
docker compose exec api chown $(id -u):$(id -g) /app/apps/api/alembic/versions/*.py
```

Check that `upgrade()` drops only the intended table and handles dependent
foreign keys or indexes in a valid order. Check `downgrade()` as well: it
should recreate the table and its constraints, but it will recreate it empty.
If you need the old data after rollback, preserve and restore it separately;
Alembic cannot recover rows removed by `drop_table`.

**3. Preview and apply.** When the impact is uncertain, inspect generated SQL
before applying:

```bash
docker compose exec api alembic -c ../alembic.ini upgrade head --sql
docker compose exec api alembic -c ../alembic.ini upgrade head
```

Verify the table is gone and the application starts. Commit the model/reference
removal and migration together. Never remove a table by hand in a shared or
deployed database; use a migration so every environment records the same
schema change.

---

## Rolling back

```bash
docker compose exec api alembic -c ../alembic.ini downgrade -1     # back one
docker compose exec api alembic -c ../alembic.ini upgrade head     # forward again
```

A down-then-up cycle is the quickest way to find out whether your `downgrade()`
is actually correct. Worth doing once on any migration you hand-edited.

**Never edit a migration that has been applied anywhere but your own machine.**
Once it is pushed, correct it with a new migration on top. Editing in place
means anyone who already ran it has a database that no longer matches the file,
and Alembic has no way to notice.

The one exception is a fix confined to `downgrade()`, leaving `upgrade()` and
the revision id untouched. Nothing an applied database contains came from
`downgrade()`, so amending it cannot put any schema out of step with its file.
This is the only reason the `userrole` fix below could be made in place — and a
follow-up migration could not have fixed it anyway, since its `downgrade()`
would run *before* the one that drops `users`, while the type is still in use.

### Enum types and the downgrade path

`16e654f7042e_users_and_games.py` is worth reading as an example. Its
`downgrade()` ends with a line autogenerate did not write:

```python
op.drop_table('users')
sa.Enum(name='userrole').drop(op.get_bind())
```

Dropping the `users` table does not drop the `userrole` type it created, so
without that line a `downgrade base` leaves the type behind and the next
`upgrade head` fails with `type "userrole" already exists`. Any migration you
write that creates or drops an enum-backed table needs the same treatment.

---

## Command reference

Every command runs inside the api container, from its working directory
(`/app/apps/api/src`), which is why they all need `-c ../alembic.ini`.

| Command | What it does |
| --- | --- |
| `alembic -c ../alembic.ini current` | Which revision the database is on |
| `alembic -c ../alembic.ini history --verbose` | Full migration history |
| `alembic -c ../alembic.ini heads` | Latest revision(s). More than one means a branch to merge |
| `alembic -c ../alembic.ini revision --autogenerate -m "..."` | Generate from model diffs |
| `alembic -c ../alembic.ini revision -m "..."` | Empty migration to write by hand — for data backfills and renames |
| `alembic -c ../alembic.ini upgrade head` | Apply everything outstanding |
| `alembic -c ../alembic.ini downgrade -1` | Undo the last migration |
| `alembic -c ../alembic.ini stamp head` | Mark as applied **without running it**. Only for repairing a mismatch |
| `alembic -c ../alembic.ini upgrade head --sql` | Print the SQL instead of running it |

Prefix each with `docker compose exec api `.

## Rules of thumb

- **Model and migration ship in the same commit.** Always.
- **Import every new model in `alembic/env.py`.** Otherwise autogenerate sees
  nothing.
- **Read every generated migration.** Especially any `drop_column` or
  `drop_table` you did not ask for.
- **`--autogenerate` is for schema, not data.** Backfills go in a hand-written
  migration (`revision -m` with no `--autogenerate`).
- **One logical change per migration.** Easier to review, and far easier to
  roll back.
- **If you are ever unsure what a migration will do**, run it with `--sql` and
  read the SQL.
- **Test from empty before pushing anything structural:**
  `make drop-db && make run`, then check the schema and sign up.
