# Fixing the SQLAlchemy message mapper error

This guide explains how to fix this startup error:

```text
sqlalchemy.exc.InvalidRequestError: One or more mappers failed to initialize - can't proceed with initialization of other mappers. Triggering mapper: 'Mapper[Message(messages)]'. Original exception was: Mapper 'Mapper[Game(games)]' has no property 'messages'.
```

## What the error means

SQLAlchemy connects model classes using `relationship()`. In this case, the `Message` model said that its matching property on `Game` was named `messages`. The `Game` model did not have that property, so SQLAlchemy could not finish setting up the models. The API stopped during startup.

This is an ORM relationship problem. It does not mean the `messages` database table is missing.

## Fix it step by step

### Step 1: Find the relationship named in the error

Read the `Triggering mapper` and `has no property` parts of the error. Here they say:

- The model being configured is `Message`.
- It expects a property named `messages` on `Game`.

Open [message.py](../apps/api/src/api/models/message.py) and find its relationship:

```python
game = relationship("Game", back_populates="messages")
```

The value of `back_populates` is the name SQLAlchemy expects on the other model.

### Step 2: Check the other model

Open [game.py](../apps/api/src/api/models/game.py). Look for a relationship property named exactly `messages`. It was missing, which caused this error.

### Step 3: Add the matching relationship

Add the matching relationship to the `Game` model:

```python
messages = relationship("Message", back_populates="game")
```

The two declarations must point back to each other:

- `Message.game` uses `back_populates="messages"`.
- `Game.messages` uses `back_populates="game"`.

Names are case-sensitive. If one side is renamed, update the other side to match.

### Step 4: Check model registration if the error changes

If SQLAlchemy now reports that it cannot find a class such as `Game`, `Message`, or `User`, check that the module defining that model is imported during application startup. String names in `relationship()` only work after the matching model class has been registered with SQLAlchemy's model base.

### Step 5: Verify the fix

From the repository root, restart the API:

```bash
docker compose restart api
```

Then check its startup log:

```bash
docker compose logs --tail=100 api
```

The API should start without the `InvalidRequestError`. If you need a direct mapper check, run this inside the running API container:

```bash
docker compose exec api python -c 'from sqlalchemy.orm import configure_mappers; from api.models.user import User; from api.models.game import Game; from api.models.message import Message; configure_mappers(); print("mappers configured")'
```

A successful check prints `mappers configured`.

## Do I need a database migration?

No migration is needed for this fix. Adding `relationship()` tells SQLAlchemy how two Python models relate; it does not add or change a database column or table. A migration is needed when the database structure itself changes, such as adding a column or table.
