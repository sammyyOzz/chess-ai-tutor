"""Everything the admin app reads and changes.

Guarded end to end by `get_current_admin`, so there is no route in here that a
player can reach. Nothing is invented: every number comes from the same tables
the rest of the API writes, and the monthly usage counters come from the same
Redis keys `entitlements` increments — so a figure shown here and a figure shown
to the player can never drift apart.

Reads are paginated and filtered server-side. A deployment with a hundred
thousand games should not hand the browser all of them and let it sort.
"""
import os
from datetime import date, datetime, timedelta, timezone
from typing import Literal

import chess
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from redis import RedisError
from sqlalchemy import String, and_, func, or_, select
from sqlalchemy.orm import Session

from api.api.dependencies import get_current_admin
from api.core.config import config
from api.core.database import get_db
from api.core.logging import get_logger
from api.core.redis import redis_client
from api.models.game import Game
from api.models.payment import Payment
from api.models.support_message import SupportMessage
from api.models.user import Plan, PlanInterval, User, UserRole
from api.services import entitlements, paystack
from api.services.chess import DIFFICULTY_LEVELS

logger = get_logger(__name__)

admin_router = APIRouter(
  prefix="/admin",
  tags=["admin"],
  dependencies=[Depends(get_current_admin)],
)

# The DB stores naive UTC (see the model defaults), so every comparison has to
# be made against a naive `now` or Postgres will refuse to compare the two.
def _now() -> datetime:
  return datetime.now(timezone.utc).replace(tzinfo=None)


# `plan == pro` on its own is not the same as "is paying right now": a lapsed
# subscription keeps the column and only fails on the expiry. This is the SQL
# twin of User.has_pro, minus the admin bypass — an admin is not a customer.
def _is_paying(now: datetime):
  return and_(User.plan == Plan.pro, User.plan_expires_at.isnot(None), User.plan_expires_at > now)


# A game's result is not a column — it is whatever the final FEN says. Cheap
# enough to derive for a page of rows, and it cannot go stale the way a stored
# copy would.
def _outcome(fen: str) -> str:
  try:
    board = chess.Board(fen)
  except ValueError:
    return "unknown"

  if board.is_checkmate():
    # The side to move is the one that has been mated.
    return "black_won" if board.turn == chess.WHITE else "white_won"
  if board.is_stalemate():
    return "stalemate"
  if board.is_insufficient_material():
    return "insufficient_material"
  if board.can_claim_fifty_moves() or board.can_claim_threefold_repetition():
    return "draw_claimable"
  return "ongoing"


def _move_count(game: Game) -> int:
  return len(game.move_history or [])


def _user_row(user: User, games: int = 0, spend: int = 0, last_active: datetime | None = None) -> dict:
  return {
    "id": str(user.id),
    "email": user.email,
    "username": user.username,
    "role": user.role.value,
    "is_active": bool(user.is_active),
    # `plan` is the column; `effective_plan` is what the account can actually
    # do right now, expiry and admin bypass included. The table shows both, so
    # a lapsed pro is visible as exactly that.
    "plan": user.plan.value,
    "effective_plan": "pro" if user.has_pro else "free",
    "plan_interval": user.plan_interval.value if user.plan_interval else None,
    "plan_expires_at": user.plan_expires_at.isoformat() if user.plan_expires_at else None,
    "plan_cancelled_at": user.plan_cancelled_at.isoformat() if user.plan_cancelled_at else None,
    "auth_methods": [
      method
      for method, present in (("password", bool(user.hashed_password)), ("google", bool(user.google_sub)))
      if present
    ],
    "has_subscription": bool(user.paystack_subscription_code),
    "created_at": user.created_at.isoformat(),
    "games": games,
    "total_spend": spend,
    "last_active_at": last_active.isoformat() if last_active else None,
  }


def _game_row(game: Game, user: User | None = None) -> dict:
  return {
    "id": str(game.id),
    "user": {
      "id": str(user.id),
      "email": user.email,
      "username": user.username,
    }
    if user
    else None,
    "status": game.status,
    "difficulty": game.difficulty,
    "moves": _move_count(game),
    "outcome": _outcome(game.fen),
    "created_at": game.created_at.isoformat(),
    "updated_at": game.updated_at.isoformat(),
  }


def _payment_row(payment: Payment, user: User | None = None) -> dict:
  return {
    "id": str(payment.id),
    "reference": payment.reference,
    "user": {
      "id": str(user.id),
      "email": user.email,
      "username": user.username,
    }
    if user
    else None,
    "amount": payment.amount,
    "currency": payment.currency,
    "interval": payment.interval,
    "status": payment.status,
    "created_at": payment.created_at.isoformat(),
  }


def _paginate(query, page: int, page_size: int) -> tuple[list, int]:
  """One count and one page. The count runs on the filtered query, so the
  browser's pager reflects the filters that produced the rows."""
  total = query.order_by(None).count()
  rows = query.offset((page - 1) * page_size).limit(page_size).all()
  return rows, total


# ---------------------------------------------------------------------------
# Dashboard
# ---------------------------------------------------------------------------

def _redis_usage_total(bucket: str) -> int | None:
  """This month's usage across every account, from the quota counters.

  `None` when Redis is unreachable — which is not the same as zero, and the
  dashboard says so rather than drawing a flat line.
  """
  period = datetime.now(timezone.utc).strftime("%Y-%m")
  try:
    total = 0
    for key in redis_client.scan_iter(match=f"quota:{bucket}:*:{period}", count=500):
      total += int(redis_client.get(key) or 0)
    return total
  except (RedisError, ValueError) as exc:
    logger.warning("Admin usage total skipped, Redis unavailable: %s", exc)
    return None


@admin_router.get("/overview")
def overview(db: Session = Depends(get_db)):
  """The dashboard's headline numbers."""
  now = _now()
  since_7 = now - timedelta(days=7)
  since_30 = now - timedelta(days=30)

  users_total = db.query(func.count(User.id)).scalar() or 0
  paying = db.query(func.count(User.id)).filter(_is_paying(now)).scalar() or 0

  users = {
    "total": users_total,
    "active": db.query(func.count(User.id)).filter(User.is_active.is_(True)).scalar() or 0,
    "disabled": db.query(func.count(User.id)).filter(User.is_active.is_(False)).scalar() or 0,
    "admins": db.query(func.count(User.id)).filter(User.role == UserRole.admin).scalar() or 0,
    "new_7d": db.query(func.count(User.id)).filter(User.created_at >= since_7).scalar() or 0,
    "new_30d": db.query(func.count(User.id)).filter(User.created_at >= since_30).scalar() or 0,
    "paying": paying,
    # Cancelled but still inside the period they paid for — the churn that has
    # not landed yet, and the most useful number on the page.
    "cancelling": db.query(func.count(User.id))
    .filter(_is_paying(now), User.plan_cancelled_at.isnot(None))
    .scalar()
    or 0,
    # Was pro, no longer is. Distinct from "never subscribed".
    "lapsed": db.query(func.count(User.id))
    .filter(User.plan == Plan.pro, or_(User.plan_expires_at.is_(None), User.plan_expires_at <= now))
    .scalar()
    or 0,
    "conversion_rate": round(paying / users_total * 100, 2) if users_total else 0.0,
  }

  moves_expr = func.coalesce(func.json_array_length(Game.move_history), 0)
  games_total = db.query(func.count(Game.id)).scalar() or 0
  moves_total = db.query(func.coalesce(func.sum(moves_expr), 0)).scalar() or 0

  games = {
    "total": games_total,
    "active": db.query(func.count(Game.id)).filter(Game.status == "active").scalar() or 0,
    "completed": db.query(func.count(Game.id)).filter(Game.status == "completed").scalar() or 0,
    "abandoned": db.query(func.count(Game.id)).filter(Game.status == "abandoned").scalar() or 0,
    "new_7d": db.query(func.count(Game.id)).filter(Game.created_at >= since_7).scalar() or 0,
    "new_30d": db.query(func.count(Game.id)).filter(Game.created_at >= since_30).scalar() or 0,
    "moves_total": int(moves_total),
    "avg_moves": round(float(moves_total) / games_total, 1) if games_total else 0.0,
    # Distinct accounts that touched a game in the window. The closest thing to
    # an active-user count without an events table.
    "players_7d": db.query(func.count(func.distinct(Game.user_id))).filter(Game.updated_at >= since_7).scalar() or 0,
    "players_30d": db.query(func.count(func.distinct(Game.user_id))).filter(Game.updated_at >= since_30).scalar() or 0,
  }

  paid = db.query(Payment).filter(Payment.status == "success")
  gross_total = paid.with_entities(func.coalesce(func.sum(Payment.amount), 0)).scalar() or 0

  # A Paystack account is normally single-currency, but nothing stops a second
  # one appearing in the table, and silently adding kobo to cents would be a
  # fabricated number. Summed per currency, headline in the configured one.
  by_currency = [
    {"currency": row.currency, "gross": int(row.gross), "count": int(row.count)}
    for row in db.query(
      Payment.currency.label("currency"),
      func.coalesce(func.sum(Payment.amount), 0).label("gross"),
      func.count(Payment.id).label("count"),
    )
    .filter(Payment.status == "success")
    .group_by(Payment.currency)
    .all()
  ]

  # Everything still running, normalised to a month. A quarterly subscription
  # contributes a third of its price.
  monthly_subs = db.query(func.count(User.id)).filter(_is_paying(now), User.plan_interval == PlanInterval.monthly).scalar() or 0
  quarterly_subs = db.query(func.count(User.id)).filter(_is_paying(now), User.plan_interval == PlanInterval.quarterly).scalar() or 0
  mrr = monthly_subs * config.PRO_MONTHLY_AMOUNT + round(quarterly_subs * config.PRO_QUARTERLY_AMOUNT / 3)

  revenue = {
    "currency": config.PAYSTACK_CURRENCY,
    "gross_total": int(gross_total),
    "gross_7d": int(
      paid.with_entities(func.coalesce(func.sum(Payment.amount), 0)).filter(Payment.created_at >= since_7).scalar() or 0
    ),
    "gross_30d": int(
      paid.with_entities(func.coalesce(func.sum(Payment.amount), 0)).filter(Payment.created_at >= since_30).scalar() or 0
    ),
    "payments_succeeded": paid.count(),
    "payments_failed": db.query(func.count(Payment.id)).filter(Payment.status != "success").scalar() or 0,
    "mrr": int(mrr),
    "monthly_subs": monthly_subs,
    "quarterly_subs": quarterly_subs,
    # Averaged over every account, not just payers — the number a growth
    # dashboard means by ARPU.
    "arpu": round(int(gross_total) / users_total, 2) if users_total else 0.0,
    "by_currency": by_currency,
  }

  usage = {
    "period": datetime.now(timezone.utc).strftime("%Y-%m"),
    "tutor_messages": _redis_usage_total(entitlements.TUTOR),
    "voice_turns": _redis_usage_total(entitlements.VOICE),
  }

  return {"users": users, "games": games, "revenue": revenue, "usage": usage}


@admin_router.get("/timeseries")
def timeseries(days: int = Query(30, ge=7, le=365), db: Session = Depends(get_db)):
  """Daily signups, games, active players and revenue over the window.

  Grouped in the database and then filled out to a dense run of days here: a
  day with nothing in it has to appear as a zero, or the chart draws a straight
  line across a gap and hides an outage.
  """
  now = _now()
  start_day = (now - timedelta(days=days - 1)).date()
  start = datetime.combine(start_day, datetime.min.time())

  def by_day(query) -> dict[date, int]:
    return {row[0]: int(row[1]) for row in query.all()}

  signups = by_day(
    db.query(func.date(User.created_at), func.count(User.id))
    .filter(User.created_at >= start)
    .group_by(func.date(User.created_at))
  )
  games = by_day(
    db.query(func.date(Game.created_at), func.count(Game.id))
    .filter(Game.created_at >= start)
    .group_by(func.date(Game.created_at))
  )
  players = by_day(
    db.query(func.date(Game.updated_at), func.count(func.distinct(Game.user_id)))
    .filter(Game.updated_at >= start)
    .group_by(func.date(Game.updated_at))
  )
  revenue = by_day(
    db.query(func.date(Payment.created_at), func.coalesce(func.sum(Payment.amount), 0))
    .filter(Payment.created_at >= start, Payment.status == "success")
    .group_by(func.date(Payment.created_at))
  )

  series = []
  for offset in range(days):
    day = start_day + timedelta(days=offset)
    series.append(
      {
        "date": day.isoformat(),
        "signups": signups.get(day, 0),
        "games": games.get(day, 0),
        "players": players.get(day, 0),
        "revenue": revenue.get(day, 0),
      }
    )

  return {"days": days, "currency": config.PAYSTACK_CURRENCY, "series": series}


@admin_router.get("/breakdown")
def breakdown(db: Session = Depends(get_db)):
  """The categorical splits the dashboard charts."""
  now = _now()

  difficulty_counts = {
    row[0]: int(row[1])
    for row in db.query(Game.difficulty, func.count(Game.id)).group_by(Game.difficulty).all()
  }
  # Walked in ladder order rather than count order, so the chart reads as a
  # difficulty curve instead of a leaderboard — and a level nobody picked still
  # shows as the zero it is.
  by_difficulty = [
    {"difficulty": level, "games": difficulty_counts.get(level, 0)} for level in DIFFICULTY_LEVELS
  ]
  # Anything written before the column existed, or by a future level not in the
  # ladder, would otherwise vanish from a chart that claims to be a total.
  unknown = sum(count for level, count in difficulty_counts.items() if level not in DIFFICULTY_LEVELS)
  if unknown:
    by_difficulty.append({"difficulty": "other", "games": unknown})

  by_status = [
    {"status": row[0], "games": int(row[1])}
    for row in db.query(Game.status, func.count(Game.id)).group_by(Game.status).order_by(func.count(Game.id).desc()).all()
  ]

  paying = db.query(func.count(User.id)).filter(_is_paying(now)).scalar() or 0
  total = db.query(func.count(User.id)).scalar() or 0
  by_plan = [
    {"plan": "pro", "users": paying},
    {"plan": "free", "users": max(0, total - paying)},
  ]

  password_only = db.query(func.count(User.id)).filter(User.hashed_password.isnot(None), User.google_sub.is_(None)).scalar() or 0
  google_only = db.query(func.count(User.id)).filter(User.google_sub.isnot(None), User.hashed_password.is_(None)).scalar() or 0
  both = db.query(func.count(User.id)).filter(User.google_sub.isnot(None), User.hashed_password.isnot(None)).scalar() or 0
  by_auth = [
    {"method": "password", "users": password_only},
    {"method": "google", "users": google_only},
    {"method": "both", "users": both},
  ]

  by_interval = [
    {"interval": row[0] or "unknown", "gross": int(row[1]), "payments": int(row[2])}
    for row in db.query(
      Payment.interval,
      func.coalesce(func.sum(Payment.amount), 0),
      func.count(Payment.id),
    )
    .filter(Payment.status == "success")
    .group_by(Payment.interval)
    .all()
  ]

  return {
    "games_by_difficulty": by_difficulty,
    "games_by_status": by_status,
    "users_by_plan": by_plan,
    "users_by_auth": by_auth,
    "revenue_by_interval": by_interval,
    "currency": config.PAYSTACK_CURRENCY,
  }


# ---------------------------------------------------------------------------
# Users
# ---------------------------------------------------------------------------

@admin_router.get("/users")
def list_users(
  db: Session = Depends(get_db),
  search: str = Query("", max_length=200),
  plan: Literal["all", "pro", "free"] = "all",
  role: Literal["all", "admin", "user"] = "all",
  account: Literal["all", "active", "disabled"] = "all",
  sort: Literal["created_at", "games", "spend", "last_active", "email"] = "created_at",
  direction: Literal["asc", "desc"] = "desc",
  page: int = Query(1, ge=1),
  page_size: int = Query(25, ge=1, le=100),
):
  now = _now()

  # Correlated subqueries rather than joins: a join to games and payments at
  # once multiplies the rows and inflates both aggregates.
  games_count = (
    select(func.count(Game.id)).where(Game.user_id == User.id).correlate(User).scalar_subquery()
  )
  spend = (
    select(func.coalesce(func.sum(Payment.amount), 0))
    .where(Payment.user_id == User.id, Payment.status == "success")
    .correlate(User)
    .scalar_subquery()
  )
  last_active = (
    select(func.max(Game.updated_at)).where(Game.user_id == User.id).correlate(User).scalar_subquery()
  )

  query = db.query(
    User,
    games_count.label("games"),
    spend.label("spend"),
    last_active.label("last_active"),
  )

  term = search.strip()
  if term:
    like = f"%{term}%"
    query = query.filter(or_(User.email.ilike(like), User.username.ilike(like), User.id.cast(String).ilike(like)))

  if plan == "pro":
    query = query.filter(_is_paying(now))
  elif plan == "free":
    query = query.filter(~_is_paying(now))

  if role != "all":
    query = query.filter(User.role == (UserRole.admin if role == "admin" else UserRole.user))

  if account != "all":
    query = query.filter(User.is_active.is_(account == "active"))

  column = {
    "created_at": User.created_at,
    "email": User.email,
    "games": games_count,
    "spend": spend,
    "last_active": last_active,
  }[sort]
  query = query.order_by(column.desc() if direction == "desc" else column.asc())

  rows, total = _paginate(query, page, page_size)

  return {
    "users": [_user_row(row[0], int(row[1] or 0), int(row[2] or 0), row[3]) for row in rows],
    "total": total,
    "page": page,
    "page_size": page_size,
    "currency": config.PAYSTACK_CURRENCY,
  }


def _get_user(db: Session, user_id: str) -> User:
  user = db.query(User).filter(User.id == user_id).first()
  if not user:
    raise HTTPException(status_code=404, detail="User not found")
  return user


@admin_router.get("/users/{user_id}")
def get_user(user_id: str, db: Session = Depends(get_db)):
  user = _get_user(db, user_id)

  games = db.query(Game).filter(Game.user_id == user.id).order_by(Game.updated_at.desc()).limit(10).all()
  payments = db.query(Payment).filter(Payment.user_id == user.id).order_by(Payment.created_at.desc()).all()
  spend = (
    db.query(func.coalesce(func.sum(Payment.amount), 0))
    .filter(Payment.user_id == user.id, Payment.status == "success")
    .scalar()
    or 0
  )
  games_count = db.query(func.count(Game.id)).filter(Game.user_id == user.id).scalar() or 0
  last_active = db.query(func.max(Game.updated_at)).filter(Game.user_id == user.id).scalar()

  return {
    "user": _user_row(user, int(games_count), int(spend), last_active),
    # The player's own allowance counters, read from the same place the chat
    # route checks them — so support sees exactly what the player sees.
    "usage": entitlements.usage_summary(user),
    "recent_games": [_game_row(game) for game in games],
    "payments": [_payment_row(payment) for payment in payments],
  }


class UpdateUserRequest(BaseModel):
  is_active: bool | None = None
  role: Literal["admin", "user"] | None = None
  plan: Literal["pro", "free"] | None = None
  # How long a manually granted Pro period runs. Ignored when revoking.
  plan_days: int = Field(default=30, ge=1, le=3650)


@admin_router.patch("/users/{user_id}")
def update_user(
  user_id: str,
  body: UpdateUserRequest,
  db: Session = Depends(get_db),
  current_admin: User = Depends(get_current_admin),
):
  """Disable an account, change its role, or grant and revoke Pro by hand.

  A granted Pro period is local to this database: it does not create anything
  at Paystack, and it does not renew. Revoking likewise leaves any real
  subscription alone — cancel that at Paystack, or the next webhook will simply
  put the plan back.
  """
  user = _get_user(db, user_id)

  # Locking yourself out, or demoting the last admin, leaves the panel with no
  # way back in. Both are refused rather than warned about.
  if user.id == current_admin.id and (body.is_active is False or body.role == "user"):
    raise HTTPException(status_code=400, detail="You cannot disable or demote your own account.")

  if body.role == "user" and user.role == UserRole.admin:
    remaining = db.query(func.count(User.id)).filter(User.role == UserRole.admin, User.id != user.id).scalar() or 0
    if remaining == 0:
      raise HTTPException(status_code=400, detail="This is the last admin account.")

  if body.is_active is not None:
    user.is_active = body.is_active

  if body.role is not None:
    user.role = UserRole.admin if body.role == "admin" else UserRole.user

  if body.plan == "pro":
    user.plan = Plan.pro
    user.plan_interval = PlanInterval.monthly
    user.plan_expires_at = _now() + timedelta(days=body.plan_days)
    user.plan_cancelled_at = None
  elif body.plan == "free":
    user.plan = Plan.free
    user.plan_interval = None
    user.plan_expires_at = None
    user.plan_cancelled_at = None

  db.commit()
  db.refresh(user)

  logger.info("Admin %s updated user %s: %s", current_admin.email, user.email, body.model_dump(exclude_none=True))
  return {"user": _user_row(user)}


@admin_router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(
  user_id: str,
  db: Session = Depends(get_db),
  current_admin: User = Depends(get_current_admin),
):
  """Delete an account and everything belonging to it.

  Games and payments carry a foreign key to the user, so they go first — the
  delete would otherwise be refused by the constraint. This is irreversible and
  takes the payment audit trail with it; disable the account instead if the
  record matters.
  """
  user = _get_user(db, user_id)

  if user.id == current_admin.id:
    raise HTTPException(status_code=400, detail="You cannot delete your own account.")

  db.query(Game).filter(Game.user_id == user.id).delete(synchronize_session=False)
  db.query(Payment).filter(Payment.user_id == user.id).delete(synchronize_session=False)
  db.delete(user)
  db.commit()

  logger.info("Admin %s deleted user %s", current_admin.email, user.email)


# ---------------------------------------------------------------------------
# Games
# ---------------------------------------------------------------------------

@admin_router.get("/games")
def list_games(
  db: Session = Depends(get_db),
  search: str = Query("", max_length=200),
  game_status: Literal["all", "active", "completed", "abandoned"] = "all",
  difficulty: str = "all",
  user_id: str = "",
  sort: Literal["created_at", "updated_at", "moves"] = "updated_at",
  direction: Literal["asc", "desc"] = "desc",
  page: int = Query(1, ge=1),
  page_size: int = Query(25, ge=1, le=100),
):
  moves_expr = func.coalesce(func.json_array_length(Game.move_history), 0)
  query = db.query(Game, User).join(User, Game.user_id == User.id)

  term = search.strip()
  if term:
    like = f"%{term}%"
    query = query.filter(or_(Game.id.cast(String).ilike(like), User.email.ilike(like), User.username.ilike(like)))

  if game_status != "all":
    query = query.filter(Game.status == game_status)

  if difficulty != "all":
    query = query.filter(Game.difficulty == difficulty)

  if user_id:
    query = query.filter(Game.user_id == user_id)

  column = {"created_at": Game.created_at, "updated_at": Game.updated_at, "moves": moves_expr}[sort]
  query = query.order_by(column.desc() if direction == "desc" else column.asc())

  rows, total = _paginate(query, page, page_size)

  return {
    "games": [_game_row(game, user) for game, user in rows],
    "total": total,
    "page": page,
    "page_size": page_size,
    "difficulties": list(DIFFICULTY_LEVELS),
  }


@admin_router.get("/games/{game_id}")
def get_game(game_id: str, db: Session = Depends(get_db)):
  row = db.query(Game, User).join(User, Game.user_id == User.id).filter(Game.id == game_id).first()
  if not row:
    raise HTTPException(status_code=404, detail="Game not found")

  game, user = row
  return {
    "game": {
      **_game_row(game, user),
      "fen": game.fen,
      "move_history": game.move_history or [],
      "undone_moves": game.undone_moves or [],
    }
  }


@admin_router.delete("/games/{game_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_game(
  game_id: str,
  db: Session = Depends(get_db),
  current_admin: User = Depends(get_current_admin),
):
  game = db.query(Game).filter(Game.id == game_id).first()
  if not game:
    raise HTTPException(status_code=404, detail="Game not found")

  db.delete(game)
  db.commit()
  logger.info("Admin %s deleted game %s", current_admin.email, game_id)


# ---------------------------------------------------------------------------
# Payments
# ---------------------------------------------------------------------------

@admin_router.get("/payments")
def list_payments(
  db: Session = Depends(get_db),
  search: str = Query("", max_length=200),
  payment_status: Literal["all", "success", "failed"] = "all",
  interval: Literal["all", "monthly", "quarterly"] = "all",
  page: int = Query(1, ge=1),
  page_size: int = Query(25, ge=1, le=100),
):
  query = db.query(Payment, User).join(User, Payment.user_id == User.id)

  term = search.strip()
  if term:
    like = f"%{term}%"
    query = query.filter(or_(Payment.reference.ilike(like), User.email.ilike(like), User.username.ilike(like)))

  if payment_status == "success":
    query = query.filter(Payment.status == "success")
  elif payment_status == "failed":
    query = query.filter(Payment.status != "success")

  if interval != "all":
    query = query.filter(Payment.interval == interval)

  query = query.order_by(Payment.created_at.desc())
  rows, total = _paginate(query, page, page_size)

  # Totals for the filtered set, not just the page on screen — otherwise the
  # figure above the table contradicts the filter that produced it.
  filtered_gross = (
    query.order_by(None).with_entities(func.coalesce(func.sum(Payment.amount), 0)).scalar() or 0
  )

  return {
    "payments": [_payment_row(payment, user) for payment, user in rows],
    "total": total,
    "page": page,
    "page_size": page_size,
    "filtered_gross": int(filtered_gross),
    "currency": config.PAYSTACK_CURRENCY,
  }


# ---------------------------------------------------------------------------
# Support inbox
# ---------------------------------------------------------------------------

@admin_router.get("/support-messages")
def list_support_messages(
  db: Session = Depends(get_db),
  page: int = Query(1, ge=1),
  page_size: int = Query(25, ge=1, le=100),
):
  query = db.query(SupportMessage, User).join(User, SupportMessage.user_id == User.id)
  total = query.order_by(None).count()
  rows = (
    query.order_by(SupportMessage.created_at.desc(), SupportMessage.id.desc())
    .offset((page - 1) * page_size)
    .limit(page_size)
    .all()
  )
  return {
    "messages": [
      {
        "id": str(message.id),
        "subject": message.subject,
        "message": message.message,
        "created_at": message.created_at.isoformat(),
        "user": {"id": str(user.id), "username": user.username, "email": user.email},
      }
      for message, user in rows
    ],
    "total": total,
    "page": page,
    "page_size": page_size,
  }


# ---------------------------------------------------------------------------
# System
# ---------------------------------------------------------------------------

@admin_router.get("/system")
def system(db: Session = Depends(get_db)):
  """What this deployment is wired to, and whether its dependencies answer.

  Nothing secret leaves here — the presence of a key, never the key.
  """
  services = []

  try:
    db.execute(select(1))
    services.append({"name": "PostgreSQL", "status": "up", "detail": "Query answered"})
  except Exception as exc:
    services.append({"name": "PostgreSQL", "status": "down", "detail": str(exc)[:200]})

  try:
    info = redis_client.info()
    services.append(
      {
        "name": "Redis",
        "status": "up",
        "detail": f"v{info.get('redis_version', '?')} · {info.get('used_memory_human', '?')} used · "
        f"{info.get('connected_clients', '?')} clients",
      }
    )
  except RedisError as exc:
    services.append({"name": "Redis", "status": "down", "detail": str(exc)[:200]})

  try:
    from api.tasks.analysis import celery_app

    # Short timeout: an unreachable broker must not hold the request open.
    replies = celery_app.control.ping(timeout=1) or []
    services.append(
      {
        "name": "Celery workers",
        "status": "up" if replies else "down",
        "detail": f"{len(replies)} worker(s) responding" if replies else "No worker answered the ping",
      }
    )
  except Exception as exc:
    services.append({"name": "Celery workers", "status": "unknown", "detail": str(exc)[:200]})

  stockfish_ok = bool(config.STOCKFISH_PATH) and os.path.exists(config.STOCKFISH_PATH)
  services.append(
    {
      "name": "Stockfish",
      "status": "up" if stockfish_ok else "down",
      "detail": config.STOCKFISH_PATH if stockfish_ok else f"Not found at {config.STOCKFISH_PATH or '(unset)'}",
    }
  )

  integrations = [
    {
      "name": "Paystack",
      "configured": paystack.is_configured(),
      "detail": "Billing live" if paystack.is_configured() else "No secret key — checkout returns 503",
    },
    {
      "name": "Google sign-in",
      "configured": bool(config.GOOGLE_CLIENT_ID),
      "detail": "Client id set" if config.GOOGLE_CLIENT_ID else "Blank — the button is hidden",
    },
    {
      "name": "Paystack plans",
      "configured": bool(config.PAYSTACK_PLAN_CODE_MONTHLY and config.PAYSTACK_PLAN_CODE_QUARTERLY),
      "detail": "Monthly and quarterly plan codes set" if config.PAYSTACK_PLAN_CODE_MONTHLY and config.PAYSTACK_PLAN_CODE_QUARTERLY else "Run `make paystack-plans`",
    },
  ]

  plans = [
    {
      "plan": "free",
      "tutor_messages_per_month": entitlements.FREE.tutor_messages_per_month,
      "voice_turns_per_month": entitlements.FREE.voice_turns_per_month,
      "saved_games": entitlements.FREE.saved_games,
      "analysis_depth": entitlements.FREE.analysis_depth,
    },
    {
      "plan": "pro",
      "tutor_messages_per_month": entitlements.PRO.tutor_messages_per_month,
      "voice_turns_per_month": entitlements.PRO.voice_turns_per_month,
      "saved_games": entitlements.PRO.saved_games,
      "analysis_depth": entitlements.PRO.analysis_depth,
    },
  ]

  return {
    "services": services,
    "integrations": integrations,
    "plans": plans,
    "pricing": {
      "currency": config.PAYSTACK_CURRENCY,
      "monthly": config.PRO_MONTHLY_AMOUNT,
      "quarterly": config.PRO_QUARTERLY_AMOUNT,
    },
    "settings": {
      "cors_origins": config.cors_origins,
      "jwt_expire_minutes": config.JWT_EXPIRE_MINUTES,
      "billing_callback_url": config.BILLING_CALLBACK_URL,
      "difficulties": DIFFICULTY_LEVELS,
    },
  }
