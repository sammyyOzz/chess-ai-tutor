# Billing

How the free and Pro plans work, and what has to be set up on Paystack before
anyone can pay. Written 2026-08-27.

## The split

Both plans use the same models and the same Stockfish engine. What Pro buys is
volume and depth on the three things that cost real money to serve: the tutor's
model calls, Whisper transcription, and engine time.

| | Free | Pro |
| --- | --- | --- |
| Games, all six strengths | Unlimited | Unlimited |
| Hints, click-to-move, take-backs, move review | Yes | Yes |
| Tutor messages | 50 a month | Unlimited |
| Voice turns | 5 a month | Unlimited |
| Blunder detection | Yes, depth 12 | Yes, depth 16 |
| Saved games | 10 | Unlimited |

Prices: **$7 a month**, or **$19 a quarter**.

The numbers live in one place — `apps/api/src/api/services/entitlements.py`.
`FREE` and `PRO` are the limits; `plan_catalogue()` is what the pricing page
renders. Change them there and both the enforcement and the marketing copy move
together.

### Why a monthly bucket, not a daily one

A tutor turn is several GPT-4.1 calls carrying the position, the move history
and the engine's analysis — roughly 1–2 cents each. A daily allowance of 15
would be $5–9 a month of cost for one enthusiastic free account. A monthly
bucket bounds the worst case rather than the average.

### Admins

`UserRole.admin` bypasses everything. `User.has_pro` returns True for an admin
regardless of the plan column, so there is no separate admin path through the
limit checks — there is one check, and admins pass it.

The admin account is seeded on API startup by `api.core.seed`, from
`ADMIN_EMAIL` / `ADMIN_USERNAME` / `ADMIN_PASSWORD`. It is created only if the
email is not already registered; an existing account with that email is
promoted to admin but keeps its password. **Change `ADMIN_PASSWORD` in `.env`
before deploying** — the default is `password`.

## Setting up Paystack

1. **Get the secret key.** Paystack dashboard → Settings → API Keys & Webhooks.
   Use the `sk_test_` key until you are ready to charge real cards. Put it in
   `.env` as `PAYSTACK_SECRET_KEY`.

2. **Check the currency.** `PAYSTACK_CURRENCY` defaults to `USD`, which a
   Nigerian business has to have enabled by Paystack support. Until that is
   done, set it to `NGN` and put `PRO_MONTHLY_AMOUNT` / `PRO_QUARTERLY_AMOUNT`
   in kobo. Amounts are always in the currency's smallest unit.

3. **Create the plans.**

   ```bash
   make paystack-plans
   ```

   This creates both subscription plans on the account the secret key belongs
   to and prints their codes. Paste them into `.env` as
   `PAYSTACK_PLAN_CODE_MONTHLY` and `PAYSTACK_PLAN_CODE_QUARTERLY`.

   Run it once per account — the test keys and the live keys are separate
   accounts with separate plan codes.

4. **Point the webhook at the API.** Paystack dashboard → Settings → API Keys &
   Webhooks → Webhook URL:

   ```
   https://<your-api-host>/api/v1/billing/webhook
   ```

   It must be reachable from the internet. For local testing, tunnel it:

   ```bash
   ngrok http 8000
   ```

   and use the tunnel's URL.

5. **Set the callback.** `BILLING_CALLBACK_URL` is where Paystack sends the
   browser after checkout. It must be a page this app serves — the default is
   `http://localhost:5173/billing/callback`. Point it at the deployed frontend
   before going live.

With `PAYSTACK_SECRET_KEY` blank the app still runs: everyone stays on free,
the pricing page shows the prices with a note that checkout is off, and
`POST /billing/checkout` returns 503.

## Changing a price

Paystack has no way to change a plan's price for existing subscribers. Treat a
price change as a new plan: create it, put the new code in `.env`, and leave the
old plan alone for the people already on it.

## The flow

```
player clicks Upgrade
  POST /billing/checkout          -> Paystack transaction, with the plan code
  browser -> Paystack checkout    -> card details never touch this app
  Paystack -> /billing/callback   -> POST /billing/verify, instant confirmation
  Paystack -> /billing/webhook    -> charge.success, the authoritative grant
```

Both the callback and the webhook end up in `billing.record_charge`, which is
idempotent: the unique index on `payments.reference` means whichever arrives
first credits the account and the other is a no-op. Paystack retries a webhook
until it gets a 200, so this matters.

`subscription.create` arrives separately and carries the `email_token` — half of
the credential Paystack requires to cancel. Without it the player cannot cancel
from this app, which is why it is stored on the user row.

## Rules worth knowing

- **A charge extends from the later of now and the current expiry**, so paying
  early never loses days.
- **Cancelling does not revoke access.** It disables renewal at Paystack and
  sets `plan_cancelled_at`; `plan_expires_at` is untouched, so the player keeps
  Pro for the period they paid for.
- **Nothing downgrades on a schedule.** `User.has_pro` compares the expiry to
  now on every request. A lapsed subscription is simply not Pro on its next
  request — no cron job, nothing to fall behind.
- **A failed renewal does nothing.** Paystack retries for a few days; if it
  never succeeds the account lapses when the expiry passes. The period lengths
  (31 and 93 days) are deliberately longer than the calendar months so the
  retries have room.
- **The webhook signature is checked against the raw request body.** Do not
  re-serialise it before verifying — the bytes would change and every event
  would fail.

## Quotas

Counters live in Redis, keyed `quota:{bucket}:{user_id}:{YYYY-MM}` with a
70-day TTL. `MonthlyQuota` in `api/api/rate_limit.py` spends them, on top of the
existing per-minute rate limit — the rate limit stops a burst, the quota stops a
month's worth.

A voice turn spends both a voice turn and a tutor message, since the same agents
run either way. If the second allowance is gone the first is refunded, so a
refused request never costs the player anything.

Both the quota check and the rate limit **fail open** if Redis is unavailable. A
Redis blip must not read as "your allowance is gone" to someone who has paid.
