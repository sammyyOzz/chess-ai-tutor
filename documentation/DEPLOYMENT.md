# Deployment (Contabo + thechesstutor.com)

How to put this on the internet, on one small Contabo VPS, for about **$5 a month** plus the domain. Updated 2026-10-03.

Everything already runs in Docker, so the deployment is the same stack you run locally, with three changes: the production images instead of the development ones, nothing published except the web ports, and Caddy in front to handle HTTPS. Two files do that:

- `docker-compose.prod.yml`: the stack
- `Caddyfile`: which domain goes to which service

## What it costs

|  | Where | Price |
| --- | --- | --- |
| Server | Contabo Cloud VPS (the entry plan is plenty) | \~€4-5 / $5 a month (see your order) |
| Domain | thechesstutor.com | \~$10-15 a year |
| HTTPS certificate | Let's Encrypt, via Caddy | Free |
| Database, Redis, workers | Containers on the same server | Free |
| OpenAI usage | Pay as you go | Depends on traffic |

The only bill that grows with users is OpenAI. One server holds the API, both frontends, Postgres, Redis and the Celery worker comfortably. Contabo's entry plans come with at least 4 GB of RAM, which is enough for Stockfish and the Vite build, so you do not need to add swap. If your plan has less than 4 GB, see the swap note in step 3.

## Before you start

- Your Contabo VPS, already purchased. Contabo emails you the server's IP address and login details once it is provisioned (this can take a few minutes, sometimes longer). The same details are in the Contabo customer panel under your VPS.
- The domain `thechesstutor.com`, which is written out in full everywhere below.
- Your `OPENAI_API_KEY`.
- A terminal that can `ssh`.

You will end up with three addresses:

| Address | What it is |
| --- | --- |
| `thechesstutor.com` | the app players use |
| `api.thechesstutor.com` | the API |
| `admin.thechesstutor.com` | the operations panel |

---

## 1. Check the server

In the [Contabo customer panel](https://my.contabo.com), open your VPS and note:

- **The IPv4 address.** That address is your server for the rest of this document, and is written `YOUR_SERVER_IP` below.
- **The operating system.** You want **Ubuntu 24.04**. If the VPS came with something else, use the panel's **Reinstall** option to choose Ubuntu 24.04. This wipes the server, so do it now, before anything is on it.
- **The root password.** Contabo emails it, and you can also set a new one in the panel. If the reinstall screen offers to add an SSH key, paste your public key there (`cat ~/.ssh/id_ed25519.pub`; if you have none, run `ssh-keygen -t ed25519` first).

If you have enabled Contabo's firewall feature for this VPS in the panel, make sure it allows ports 22, 80 and 443. If you have not touched it, ignore this.

## 2. Point the domain at it

Go to wherever `thechesstutor.com` is registered and open its DNS settings. At Namecheap that is **Domain List → Manage → Advanced DNS**. If you use Contabo's nameservers or another DNS host, the records are the same.

Delete the records the registrar puts there by default (for Namecheap, a `CNAME` for `www` to a parking page, and any URL Redirect record), then add four records:

| Type | Host | Value | TTL |
| --- | --- | --- | --- |
| A Record | `@` | your server IP | Automatic |
| A Record | `www` | your server IP | Automatic |
| A Record | `api` | your server IP | Automatic |
| A Record | `admin` | your server IP | Automatic |

DNS usually takes a few minutes, occasionally an hour. Check it with:

```bash
dig +short thechesstutor.com api.thechesstutor.com admin.thechesstutor.com
```

All three must print your server's IP before step 6, because Caddy cannot get a certificate for a domain that does not yet point at it.

## 3. Set up the server

SSH in as root, using the password from Contabo (or your key, if you added one):

```bash
ssh root@YOUR_SERVER_IP
```

Update the system first:

```bash
apt update && apt -y upgrade
```

Create a normal user for yourself (working as root is how servers get wrecked):

```bash
adduser --gecos "" chess
usermod -aG sudo chess
```

Close everything except SSH and the web:

```bash
ufw allow OpenSSH
ufw allow 80
ufw allow 443
ufw --force enable
```

**Only if your plan has less than 4 GB of RAM**, add 2 GB of swap so the frontend build does not run out of memory:

```bash
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

Now, **from your own computer** (a second terminal), copy your SSH key to the new user and log in as them:

```bash
ssh-copy-id chess@YOUR_SERVER_IP
ssh chess@YOUR_SERVER_IP
```

Once that login works with your key, switch off password logins and direct root logins. Contabo servers are scanned for weak passwords within hours of going online, so do not skip this. Back on the server as `chess`:

```bash
sudo tee /etc/ssh/sshd_config.d/00-hardening.conf <<'EOF'
PermitRootLogin no
PasswordAuthentication no
EOF
sudo systemctl restart ssh
```

The file is named `00-` so it is read before any other config file Contabo or cloud-init left in that folder. Keep your current session open, and confirm in a third terminal that `ssh chess@YOUR_SERVER_IP` still works before you close it.

Install Docker:

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
```

Log out and in once more so that group membership takes effect. `docker ps` should now work without `sudo`.

## 4. Get the code and write the settings

```bash
git clone https://github.com/sammyyOzz/chess-ai-tutor.git
cd chess-ai-tutor
cp env.example .env
nano .env
```

`env.example` explains every variable. These are the ones that must change for a public deployment. The rest can keep their defaults:

| Variable | Value |
| --- | --- |
| `OPENAI_API_KEY` | your key |
| `JWT_SECRET` | a fresh random string (see below) |
| `POSTGRES_PASSWORD` | a strong password |
| `DATABASE_URL` | `postgresql://chess:THAT_SAME_PASSWORD@postgres:5432/chess_db` |
| `ADMIN_EMAIL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD` | your admin login, **not** `password` |
| `CORS_ORIGINS` | `https://thechesstutor.com,https://www.thechesstutor.com,https://admin.thechesstutor.com` |
| `VITE_API_URL` | `https://api.thechesstutor.com/api/v1` |
| `VITE_SITE_URL` | `https://thechesstutor.com` |
| `BILLING_CALLBACK_URL` | `https://thechesstutor.com/billing/callback` |

For the two secrets:

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(48))"
```

Three things to be careful about:

- `DATABASE_URL` must contain the same password as `POSTGRES_PASSWORD`, and keeps the host `postgres`. That is the container's name on the internal network, not a machine you can reach from outside.
- `VITE_API_URL` keeps the `/api/v1` on the end, and `VITE_SITE_URL` has **no** trailing slash.
- `CORS_ORIGINS` must list every origin the browser will call from, `https` and all. Miss one and that app's requests are rejected by the API.

`.env` is ignored by git and lives only on the server. Nothing in it should ever be committed.

## 5. Tell Caddy your domain

```bash
nano Caddyfile
```

Replace `example.com` with `thechesstutor.com` (it appears four times) and `you@example.com` with your own email address, which Let's Encrypt uses for expiry notices. Change nothing else: `client:80`, `api:8000` and `admin:80` are internal names, not addresses.

## 6. Start it

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

The first build takes 5-10 minutes. It builds the API image, builds both frontends, then starts Postgres, Redis, the API (which runs the database migrations before it serves), the Celery worker and Caddy. Caddy fetches the HTTPS certificates by itself, within a minute of starting.

Watch it come up:

```bash
docker compose -f docker-compose.prod.yml ps
docker compose -f docker-compose.prod.yml logs -f
```

`Ctrl-C` stops following the logs; it does not stop the app.

## 7. Check it worked

```bash
curl https://api.thechesstutor.com/health
```

Should print `{"status":"ok", ...}` with every check `ok`. Then in a browser:

- `https://thechesstutor.com`: sign up, start a game, ask the tutor something.
- `https://admin.thechesstutor.com`: sign in with `ADMIN_EMAIL` and `ADMIN_PASSWORD`. The System page should show Postgres, Redis, Celery and Stockfish all answering.

## 8. The things that need the live URLs

**Google sign-in** (if you use it): in the [Google Cloud console](https://console.cloud.google.com), under *APIs & Services → Credentials*, open your OAuth client and add `https://thechesstutor.com` to **Authorised JavaScript origins**. The localhost entry can stay.

**Paystack** (if you charge): in the Paystack dashboard, under *Settings → API Keys & Webhooks*, set the webhook URL to:

```
https://api.thechesstutor.com/api/v1/billing/webhook
```

and put the live `sk_live_` key in `.env` as `PAYSTACK_SECRET_KEY` when you are ready to take real cards. Renewals and cancellations arrive on that webhook. Without it, a subscription is charged but never extended in your database. See BILLING.md for the rest of the Paystack setup.

Both of these change `.env`, so finish with the deploy command in the next section.

---

## Deploying a change

```bash
ssh chess@YOUR_SERVER_IP
cd chess-ai-tutor
git pull
docker compose -f docker-compose.prod.yml up -d --build
```

**On a server that shares a front proxy** (see [Sharing the server with other apps](#sharing-the-server-with-other-apps)), which is how thechesstutor.com runs now, leave out `-f docker-compose.prod.yml`:

```bash
docker compose up -d --build
```

`.env` then selects the compose files. With `-f docker-compose.prod.yml`, Caddy would try to take port 80 from the front proxy and fail. The sites would stay up, but the command would report an error. Other commands below that use `-f docker-compose.prod.yml` (`ps`, `logs`, `exec`, `down`) work either way.

That rebuilds whatever changed, restarts those containers, and runs any new database migrations on the way up. Containers that did not change are left alone. Expect a few seconds of downtime while the API restarts.

**Editing `.env` requires the same command.** If you changed a `VITE_` variable, the `--build` is what makes it take effect, because Vite bakes those into the frontend bundle at build time. A plain `restart` would keep the old values.

## Sharing the server with other apps

Only one program can listen on ports 80 and 443. To host other sites on the same VPS, run one front proxy that owns those ports and handles HTTPS for every domain. Each app keeps its own Caddy as an internal router, with no published ports, on a shared Docker network called `web`:

```
internet ─► front Caddy (80/443, every certificate)
              ├─► chess-proxy:80 ─► client / api / admin   (this app)
              └─► other-proxy:80 ─► ...                    (another app)
```

Only the proxies join `web`, so the apps can't reach each other's databases or services. On the thechesstutor.com server, the front proxy is in `/home/webproxy/proxy`, under its own user.

To set this app up that way:

1. Create the network once: `docker network create web`.
2. Replace the Caddyfile with the internal one, and put your domain in it (four places):

   ```bash
   cp Caddyfile Caddyfile.bak
   cp Caddyfile.shared-proxy Caddyfile
   nano Caddyfile
   ```

3. Add this line to `.env`, so that plain `docker compose` uses `docker-compose.shared-proxy.yml` too:

   ```
   COMPOSE_FILE=docker-compose.prod.yml:docker-compose.shared-proxy.yml
   ```

4. In the front proxy's Caddyfile, send this app's domains to it:

   ```
   thechesstutor.com, www.thechesstutor.com, api.thechesstutor.com, admin.thechesstutor.com {
   	reverse_proxy chess-proxy:80
   }
   ```

5. Restart Caddy here, then reload the front proxy (from its folder):

   ```bash
   docker compose up -d --no-deps caddy                                 # here
   docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile   # in the front proxy's folder
   ```

To move an app that already serves HTTPS itself, copy its certificates into the front proxy's data volume first, so none are re-issued. For example, from the front proxy's folder:

```bash
docker run --rm -v chess-ai-tutor_caddy_data:/from:ro -v proxy_caddy_data:/to caddy:2-alpine cp -a /from/. /to/
```

The internal Caddy trusts `X-Forwarded-For` and `X-Forwarded-Proto` only from Docker-internal addresses, so the API still sees each visitor's IP and that the request came over HTTPS.

To go back to a single app on the server: restore `Caddyfile.bak`, remove the `COMPOSE_FILE` line, stop the front proxy, and run `docker compose -f docker-compose.prod.yml up -d --no-deps caddy`.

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

That writes a compressed dump at 03:00 every night and keeps the last two weeks. Copy them off the server from your own machine, so that losing the server does not lose the backups too:

```bash
rsync -av chess@YOUR_SERVER_IP:backups/ ~/chess-backups/
```

To restore one:

```bash
gunzip -c ~/backups/chess-2026-10-03.sql.gz | \
  docker compose -f docker-compose.prod.yml exec -T postgres psql -U chess chess_db
```

Contabo also offers server snapshots and an automatic backup add-on in the customer panel (availability and price depend on your plan, so check the panel). A snapshot restores the whole machine, not just the data, and is worth taking once the site is working.

## When something is wrong

Every command below runs from `~/chess-ai-tutor` on the server.

| Symptom | What to look at |
| --- | --- |
| Can't SSH in at all | Check the VPS shows as running in the Contabo panel, and that any Contabo firewall allows port 22. The panel also has a VNC console you can use to log in directly. |
| Site does not load at all | `docker compose -f docker-compose.prod.yml ps`. Is anything restarting? Also check that ports 80 and 443 are open in `sudo ufw status` and in any Contabo firewall. |
| Browser shows a certificate warning | `docker compose -f docker-compose.prod.yml logs caddy`. Almost always DNS: the domain must resolve to this server before Caddy can get a certificate. |
| Frontend loads, but every request fails | `CORS_ORIGINS` is missing that origin, or `VITE_API_URL` is wrong. Both need a rebuild after fixing. |
| Tutor replies never arrive | `logs api`. Usually a missing or out-of-credit `OPENAI_API_KEY`. |
| Moves are never marked good/blunder | `logs celery_worker`. The analysis runs there, not in the API. |
| `/health` says degraded | It names the failing check: postgres, redis or stockfish. |

Logs for one service:

```bash
docker compose -f docker-compose.prod.yml logs -f api
```

Stop everything: `docker compose -f docker-compose.prod.yml down`. Add `-v` and it also deletes the database volume. That is the one command in this document that destroys data.

## Why one server, and not something more modern

Managed hosting (Railway, Render, Fly) is easier for the first hour and three to five times the price after that, because this stack is five processes and each one bills separately. A single VPS runs all of them for the price of the cheapest managed instance, and everything above is the same Docker you already use locally.

Two things are worth adding later, both free:

- **Cloudflare** in front of the DNS (change the nameservers at your registrar) for caching and basic DDoS protection.
- **Cloudflare Pages** for the two frontends, if the server's bandwidth ever becomes the constraint. The API still needs the server.

Neither is needed to launch.