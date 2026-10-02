# Deployment

How to put this on the internet, on one small server, for about **$5 a month**
plus the domain. Written 2026-09-03.

Everything already runs in Docker, so the deployment is the same stack you run
locally, with three changes: the production images instead of the development
ones, nothing published except the web ports, and Caddy in front to handle
HTTPS. Two files do that:

- [`docker-compose.prod.yml`](../docker-compose.prod.yml) — the stack
- [`Caddyfile`](../Caddyfile) — which domain goes to which service

## What it costs

| | Where | Price |
| --- | --- | --- |
| Server | Hetzner CX22 (2 vCPU, 4 GB RAM) | ~€4 / $5 a month |
| Domain | Namecheap | ~$10-15 a year |
| HTTPS certificate | Let's Encrypt, via Caddy | Free |
| Database, Redis, workers | Containers on the same server | Free |
| OpenAI usage | Pay as you go | Depends on traffic |

The only bill that grows with users is OpenAI. One server holds the API, both
frontends, Postgres, Redis and the Celery worker comfortably.

Anything similar works — Contabo, Netcup, Vultr, DigitalOcean ($6). Pick the
cheapest with **at least 2 GB RAM**; 4 GB is more comfortable because Stockfish
and the Vite build both want memory. If you take a 2 GB box, add swap (step 3).

## Before you start

- The domain, bought from Namecheap. Below it is written `example.com` —
  replace it with yours everywhere.
- Your `OPENAI_API_KEY`.
- A terminal that can `ssh`.

You will end up with three addresses:

| Address | What it is |
| --- | --- |
| `example.com` | the app players use |
| `api.example.com` | the API |
| `admin.example.com` | the operations panel |

---

## 1. Buy the server

Sign up at [hetzner.com/cloud](https://www.hetzner.com/cloud), create a
project, then **Add Server**:

- **Location** — closest to your players.
- **Image** — Ubuntu 24.04.
- **Type** — Shared vCPU, x86, **CX22**.
- **SSH key** — paste your public key (`cat ~/.ssh/id_ed25519.pub`; if you have
  none, run `ssh-keygen -t ed25519` first). Use a key, not a password.

Create it and copy the IPv4 address it shows. That address is your server for
the rest of this document.

## 2. Point the domain at it

In Namecheap: **Domain List → Manage → Advanced DNS**.

Delete the records Namecheap puts there by default (a `CNAME` for `www` to a
parking page, and any URL Redirect record), then **Add New Record** four times:

| Type | Host | Value | TTL |
| --- | --- | --- | --- |
| A Record | `@` | your server IP | Automatic |
| A Record | `www` | your server IP | Automatic |
| A Record | `api` | your server IP | Automatic |
| A Record | `admin` | your server IP | Automatic |

DNS usually takes a few minutes, occasionally an hour. Check it with:

```bash
dig +short example.com api.example.com admin.example.com
```

All three must print your server's IP before step 6 — Caddy cannot get a
certificate for a domain that does not yet point at it.

## 3. Set up the server

SSH in as root:

```bash
ssh root@YOUR_SERVER_IP
```

Create a normal user for yourself (working as root is how servers get wrecked):

```bash
adduser --gecos "" chess
usermod -aG sudo chess
rsync --archive --chown=chess:chess ~/.ssh /home/chess
```

Close everything except SSH and the web:

```bash
ufw allow OpenSSH
ufw allow 80
ufw allow 443
ufw --force enable
```

**Only if your server has less than 4 GB of RAM**, add 2 GB of swap so the
frontend build does not run out of memory:

```bash
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

Now log out and back in as `chess`, and install Docker:

```bash
ssh chess@YOUR_SERVER_IP
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
```

Log out and in once more so that group membership takes effect. `docker ps`
should now work without `sudo`.

## 4. Get the code and write the settings

```bash
git clone https://github.com/sammyyOzz/chess-ai-tutor.git
cd chess-ai-tutor
cp env.example .env
nano .env
```

`env.example` explains every variable. These are the ones that must change for
a public deployment — the rest can keep their defaults:

| Variable | Value |
| --- | --- |
| `OPENAI_API_KEY` | your key |
| `JWT_SECRET` | a fresh random string (see below) |
| `POSTGRES_PASSWORD` | a strong password |
| `DATABASE_URL` | `postgresql://chess:THAT_SAME_PASSWORD@postgres:5432/chess_db` |
| `ADMIN_EMAIL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD` | your admin login — **not** `password` |
| `CORS_ORIGINS` | `https://example.com,https://www.example.com,https://admin.example.com` |
| `VITE_API_URL` | `https://api.example.com/api/v1` |
| `VITE_SITE_URL` | `https://example.com` |
| `BILLING_CALLBACK_URL` | `https://example.com/billing/callback` |

For the two secrets:

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(48))"
```

Three things to be careful about:

- `DATABASE_URL` must contain the same password as `POSTGRES_PASSWORD`, and
  keeps the host `postgres` — that is the container's name on the internal
  network, not a machine you can reach from outside.
- `VITE_API_URL` keeps the `/api/v1` on the end, and `VITE_SITE_URL` has **no**
  trailing slash.
- `CORS_ORIGINS` must list every origin the browser will call from, `https`
  and all. Miss one and that app's requests are rejected by the API.

`.env` is ignored by git and lives only on the server. Nothing in it should
ever be committed.

## 5. Tell Caddy your domain

```bash
nano Caddyfile
```

Replace `example.com` with your domain (it appears four times) and
`you@example.com` with your email. Change nothing else — `client:80`,
`api:8000` and `admin:80` are internal names, not addresses.

## 6. Start it

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

The first build takes 5-10 minutes. It builds the API image, builds both
frontends, then starts Postgres, Redis, the API (which runs the database
migrations before it serves), the Celery worker and Caddy. Caddy fetches the
HTTPS certificates by itself, within a minute of starting.

Watch it come up:

```bash
docker compose -f docker-compose.prod.yml ps
docker compose -f docker-compose.prod.yml logs -f
```

`Ctrl-C` stops following the logs; it does not stop the app.

## 7. Check it worked

```bash
curl https://api.example.com/health
```

Should print `{"status":"ok", ...}` with every check `ok`. Then in a browser:

- `https://example.com` — sign up, start a game, ask the tutor something.
- `https://admin.example.com` — sign in with `ADMIN_EMAIL` and
  `ADMIN_PASSWORD`. The System page should show Postgres, Redis, Celery and
  Stockfish all answering.

## 8. The things that need the live URLs

**Google sign-in** (if you use it) — in the
[Google Cloud console](https://console.cloud.google.com), under *APIs &
Services → Credentials*, open your OAuth client and add `https://example.com`
to **Authorised JavaScript origins**. The localhost entry can stay.

**Paystack** (if you charge) — in the Paystack dashboard, under *Settings → API
Keys & Webhooks*, set the webhook URL to:

```
https://api.example.com/api/v1/billing/webhook
```

and put the live `sk_live_` key in `.env` as `PAYSTACK_SECRET_KEY` when you are
ready to take real cards. Renewals and cancellations arrive on that webhook —
without it, a subscription is charged but never extended in your database. See
[BILLING.md](BILLING.md) for the rest of the Paystack setup.

Both of these change `.env`, so finish with the deploy command in step 9.

---

## Deploying a change

```bash
ssh chess@YOUR_SERVER_IP
cd chess-ai-tutor
git pull
docker compose -f docker-compose.prod.yml up -d --build
```

That rebuilds whatever changed, restarts those containers, and runs any new
database migrations on the way up. Containers that did not change are left
alone. Expect a few seconds of downtime while the API restarts.

**Editing `.env` requires the same command** — and if you changed a `VITE_`
variable, the `--build` is what makes it take effect, because Vite bakes those
into the frontend bundle at build time. A plain `restart` would keep the old
values.

## Backups

The database is the only thing you cannot rebuild. Dump it daily:

```bash
mkdir -p ~/backups
crontab -e
```

Add this line (one line):

```cron
0 3 * * * cd ~/chess-ai-tutor && docker compose -f docker-compose.prod.yml exec -T postgres pg_dump -U chess chess_db | gzip > ~/backups/chess-$(date +\%F).sql.gz && find ~/backups -name '*.sql.gz' -mtime +14 -delete
```

That writes a compressed dump at 03:00 every night and keeps the last two
weeks. Copy them off the server from your own machine, so that losing the
server does not lose the backups too:

```bash
rsync -av chess@YOUR_SERVER_IP:backups/ ~/chess-backups/
```

To restore one:

```bash
gunzip -c ~/backups/chess-2026-09-03.sql.gz | \
  docker compose -f docker-compose.prod.yml exec -T postgres psql -U chess chess_db
```

Hetzner also sells automatic server snapshots for 20% of the server price. Worth
it — it restores the whole machine, not just the data.

## When something is wrong

Every command below runs from `~/chess-ai-tutor` on the server.

| Symptom | What to look at |
| --- | --- |
| Site does not load at all | `docker compose -f docker-compose.prod.yml ps` — is anything restarting? |
| Browser shows a certificate warning | `docker compose -f docker-compose.prod.yml logs caddy`. Almost always DNS: the domain must resolve to this server before Caddy can get a certificate. |
| Frontend loads, but every request fails | `CORS_ORIGINS` is missing that origin, or `VITE_API_URL` is wrong. Both need a rebuild after fixing. |
| Tutor replies never arrive | `logs api` — usually a missing or out-of-credit `OPENAI_API_KEY`. |
| Moves are never marked good/blunder | `logs celery_worker` — the analysis runs there, not in the API. |
| `/health` says degraded | It names the failing check: postgres, redis or stockfish. |

Logs for one service:

```bash
docker compose -f docker-compose.prod.yml logs -f api
```

Stop everything: `docker compose -f docker-compose.prod.yml down`. Add `-v` and
it also deletes the database volume — that is the one command in this document
that destroys data.

## Why one server, and not something more modern

Managed hosting (Railway, Render, Fly) is easier for the first hour and three
to five times the price after that, because this stack is five processes and
each one bills separately. A single VPS runs all of them for the price of the
cheapest managed instance, and everything above is the same Docker you already
use locally.

Two things are worth adding later, both free:

- **Cloudflare** in front of the DNS (change the nameservers at Namecheap) for
  caching and basic DDoS protection.
- **Cloudflare Pages** for the two frontends, if the server's bandwidth ever
  becomes the constraint. The API still needs the server.

Neither is needed to launch.
