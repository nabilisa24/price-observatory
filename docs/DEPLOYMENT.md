# Pre-deployment runbook

The local build runs on SQLite. This document covers the production path (MySQL),
the backup and rollback procedure, environment variables, and what still has to
be done on the hosting side.

For a single-host Docker Compose deployment (Caddy + Next + FastAPI + SQLite),
see [`deploy/README.md`](../deploy/README.md).

## 1. Environment variables

| Variable | Purpose | Default |
|---|---|---|
| `API_URL` | Origin the Next.js server rewrites `/api/*` to | `http://127.0.0.1:8000` |
| `ALLOWED_ORIGINS` | Comma-separated CORS origins for FastAPI | localhost:3000 |
| `PRICE_DB_PATH` | SQLite analytical store | `data/price_observatory.db` |
| `PRICE_DB_URL` | Optional MySQL DSN; overrides SQLite | unset |
| `MYSQL_HOST/PORT/USER/PASSWORD/DATABASE` | Loader credentials | 127.0.0.1 / 3306 / root / empty / retail_price_intelligence |

Secrets belong in `.env.local` (frontend) and the host's environment/secret store
(API). `.env*` is git-ignored except `.env.example`. No credentials are read in
client components or bundled.

## 2. MySQL / MariaDB

The schema is in `db/mysql/schema.sql` (tested on MariaDB 10.4.32). It contains:

- the PRD system-of-record tables: `products`, `outlets`, `price_records`,
  `price_predictions`, `price_anomalies`, `data_sources`, `schema_migrations`
- the read model used by FastAPI: `items`, `premises`, `obs_monthly`,
  `obs_monthly_national`, `obs_daily`, `obs_recent`, `meta`, `ingested_months`

All price tables use InnoDB, foreign keys, a positive-price check, and indexes on
the product/date access paths. Exact duplicates are blocked by a unique key on
`(product_id, outlet_id, observation_date, price)`.

```powershell
# 1. Create the schema
Get-Content db\mysql\schema.sql -Raw | C:\xampp\mysql\bin\mysql.exe -u root

# 2. Load aggregates + a sample first (fast validation)
.\.venv\Scripts\python.exe db\mysql\load.py --user root --raw-limit 50000

# 3. Full load (aggregates + every retained premise record; ~3.3M rows)
.\.venv\Scripts\python.exe db\mysql\load.py --user root

# 4. Point the API at MySQL and verify
$env:PRICE_DB_URL="mysql://root@127.0.0.1:3306/retail_price_intelligence"
.\.venv\Scripts\python.exe -m uvicorn main:app --app-dir services/api --port 8000
$env:PRICE_API_BASE="http://127.0.0.1:8000"
.\.venv\Scripts\python.exe services/api/smoke_test.py
```

Verification queries:

```sql
USE retail_price_intelligence;
SELECT COUNT(*) FROM products;
SELECT COUNT(*) FROM price_records;
SELECT COUNT(*) FROM obs_monthly_national;
SELECT COUNT(*) FROM data_sources;
SELECT SUM(n_obs) FROM obs_monthly_national;
```

The row count for `obs_monthly_national` must equal the number of item/month
aggregates in SQLite; the API smoke test confirms every endpoint.

Notes:

- The loader truncates the target tables. It is a pre-deployment operation, not a
  live synchronisation tool.
- Load order respects foreign keys: products/outlets → sources → aggregates → raw
  records.
- Item codes with no official lookup definition are excluded upstream by the ETL
  (469,838 observations in the current window). They cannot be named or compared.
- The API's SQL is dialect-neutral apart from `?` placeholders, which `db.py`
  translates to `%s` for PyMySQL. Dates are stored as ISO strings in the read
  model and as `DATE` in `price_records`.

## 3. Backup

### SQLite (local default)

```powershell
npm run backup
# -> data/backups/price_observatory-YYYYMMDD-HHMMSS.db
```

`etl/backup.py` uses `VACUUM INTO` (WAL-safe point-in-time copy) and runs
`PRAGMA integrity_check` plus an observation count before reporting success.

### MySQL

```powershell
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
C:\xampp\mysql\bin\mysqldump.exe -u root --single-transaction --routines --triggers `
  retail_price_intelligence > "data\backups\retail_price_intelligence-$stamp.sql"
```

Restore:

```powershell
C:\xampp\mysql\bin\mysql.exe -u root retail_price_intelligence < "data\backups\retail_price_intelligence-YYYYMMDD-HHMMSS.sql"
```

Back up **before** every ETL run, schema change or deployment. Keep at least the
last successful backup off the host. Suggested retention: 7 daily, 4 weekly.

## 4. Rollback

1. Stop the API (and the Next.js process).
2. Restore the database:
   - SQLite: replace `data/price_observatory.db` with the backup file.
   - MySQL: import the dump above.
3. Check out the previous application commit and rebuild:
   ```powershell
   git checkout <previous-commit>
   npm ci
   npm run build
   npm start
   ```
4. Start the API and run `services/api/smoke_test.py`.
5. Confirm `/api/data/status` reports the expected latest observation date and
   observation count.

RPO equals the age of the last backup; RTO is a restore plus a rebuild (minutes).
The analytical store is reproducible from the PriceCatcher CSVs if a dump is lost.

## 5. Security posture

- Read-only SQLite connection; parameterised queries everywhere.
- Input validation via FastAPI `Query`/Pydantic limits; consistent error shape.
- Unhandled errors are logged server-side and returned as a generic message with a
  reference; stack traces, SQL and paths are not exposed.
- CORS restricted to configured origins; methods `GET`/`POST`; only JSON headers.
- Security headers set by Next.js: `X-Content-Type-Options`, `X-Frame-Options`,
  `Referrer-Policy`, `Permissions-Policy`.
- No admin endpoints exist, so there is no admin surface to authenticate. If one is
  added, it must sit behind authentication and rate limiting.
- No PII, accounts, cookies for tracking, or payments.

## 6. Remaining go-live checks

- Run the full raw MySQL load and re-run the smoke test against it (the current
  local MariaDB check used a 50k-row sample).
- Set `API_URL` and `ALLOWED_ORIGINS` to the production origins.
- Serve both apps over HTTPS behind a reverse proxy; do not expose port 8000
  directly.
- Add uptime monitoring on `/health` and `/api/data/status`.
- Run a screen-reader/keyboard pass and Lighthouse on the production URL; run the
  Playwright checks against it.
- Review the DOSM geodata repository licence with the dataset owner before public
  redistribution of the GeoJSON file.
- Confirm the deployment host has enough disk for the SQLite store (~0.6 GB) or a
  MySQL volume with backups.
