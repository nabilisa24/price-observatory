# Single-host deployment (Docker Compose)

This stack runs the whole product on one small Linux server:

```
Caddy (80/443) → Next.js (3000) → FastAPI (8000) → SQLite on the `data` volume
                                             ↑
                                   one-shot ETL service
```

The dataset is built once into the `data` volume by the `etl` service (download ~800 MB, ingest
~15–25 minutes), then the API starts. The app is read-only after that.

> **Status:** the application, API, database schema, backups and tests were verified locally.
> Docker is not installed in the development environment, so this Compose stack has **not been
> executed end-to-end here**. The commands below are the intended path; check the logs on first run.

## Requirements

- Ubuntu 22.04/24.04 (or any host with Docker + Compose v2)
- 2 vCPU, **2 GB RAM minimum** (4 GB comfortable), **20 GB disk**
- Ports 80 and 443 open
- Optional: a domain with an A record pointing at the server

## First deployment

```bash
# On the server
sudo apt-get update && sudo apt-get install -y docker.io docker-compose-v2 git
sudo usermod -aG docker "$USER"   # log out and back in

git clone https://github.com/nabilisa24/price-observatory.git
cd price-observatory/deploy
cp .env.example .env

# For a domain, edit .env:
#   DOMAIN=prices.example.com
#   ALLOWED_ORIGINS=https://prices.example.com
# For an IP-only test leave DOMAIN=:80.

docker compose up -d --build
docker compose logs -f etl      # watch the first ingestion; wait for exit
docker compose ps               # api + web + caddy should be healthy
```

Open `http://<server-ip>/` (or the domain). The ETL downloads the PriceCatcher CSVs into the
`data` volume and builds the SQLite store; this is the slow step and only happens when the volume
is empty.

## Checks

```bash
docker compose exec api python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/api/data/status').read()[:200])"
docker compose logs --tail=50 api
```

From your machine, once the domain points at the server:

```powershell
$env:PRICE_API_BASE="https://prices.example.com"
.\.venv\Scripts\python.exe services/api/smoke_test.py
```

The frontend proxies `/api` internally, so the browser never talks to port 8000.

## Monthly refresh

The ETL is idempotent: existing CSVs are kept, already-ingested months are skipped.

```bash
cd price-observatory/deploy
docker compose run --rm etl
```

No restart is needed; API caches expire within 120 seconds.

## Backup

```bash
docker compose exec api python etl/backup.py /app/data/backups
docker compose cp api:/app/data/backups ./backups
```

The script uses `VACUUM INTO` and verifies integrity. Copy `./backups` off the server. For a full
disaster restore, keep the `data` volume or the latest backup plus the `data/raw` CSVs
(re-downloadable from data.gov.my).

## Logs and updates

```bash
docker compose logs -f web api
git pull
docker compose up -d --build
```

## Why SQLite here

The API is read-only and the dataset is a single file; SQLite removes a database service and is
verified. The same codebase can run on MySQL (`PRICE_DB_URL`) — see `docs/DEPLOYMENT.md` — if the
host prefers a managed database.

## If Docker is not an option

- **VPS without Docker:** run FastAPI under systemd and Next under a process manager behind Nginx.
  The commands and rollback steps are in `docs/DEPLOYMENT.md`.
- **Vercel:** hosts the Next.js frontend only. FastAPI and the 500 MB store need a separate host
  with persistent disk, and `API_URL` must point at it. A static-only Vercel deploy will show the
  error state because there is no API.
