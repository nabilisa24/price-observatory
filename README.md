# The Price Observatory

An editorial retail-price intelligence interface for Malaysia, built on the
[PriceCatcher](https://data.gov.my/data-catalogue/pricecatcher) transactional
dataset. Prices, trends, location differences, forecasts, anomalies and basket
totals are all computed from published observations — nothing is seeded or
invented.

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4,
  Apache ECharts (charts and the Malaysia choropleth).
- **Analytics API:** Python 3, FastAPI, SQLite (read-only analytical store).
- **Design:** warm-paper editorial layout, DM Serif Display / DM Sans /
  IBM Plex Mono, forest green and terracotta accents.

## Run it locally

Prerequisites: Node 20+, Python 3.11+.

```powershell
# 1. Install frontend dependencies (once)
npm install

# 2. Create the Python environment and install the API (once)
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r services/api/requirements.txt

# 3. Build the analytical store (once; downloads ~800 MB of source CSVs)
python etl/download.py --from 2025-07
python etl/ingest.py

# 4. Terminal A — analytics API on :8000
npm run api

# 5. Terminal B — Next.js on :3000
npm run dev
```

Open http://localhost:3000. The browser calls same-origin `/api/*`, which
`next.config.ts` rewrites to the FastAPI service. Set `API_URL` in `.env.local`
to change the API origin (see `.env.example`).

In VS Code: open the `price-observatory` folder, then run the API and the dev
server in two terminals. The data build only has to run again when a new month
is published.

### Refreshing the data

```powershell
python etl/download.py          # add new months, skip existing files
python etl/ingest.py            # idempotent: skips months already ingested
```

`data/raw/` keeps the downloaded CSVs unchanged. `data/price_observatory.db`
stores the cleaned observations and pre-computed monthly aggregates.

## What is built

| Area | State |
|---|---|
| Overview (lead story, metrics, movement, map, latest records) | Complete |
| Price Explorer + product history | Complete |
| Location Comparison | Complete |
| Price Forecast (chronological backtest, intervals, model metrics) | Complete for baseline/trend models |
| Anomaly Watch (IQR and z-score) | Complete |
| Grocery Basket | Complete |
| Methodology & Data | Complete |
| ARIMA / Random Forest / XGBoost | Roadmap — deliberately not shown until evaluated on the same split |
| MySQL persistence, admin ingestion UI | Not in this local build (SQLite instead) |

## Project structure

```
etl/
  download.py          PriceCatcher CSVs + lookup tables
  ingest.py            clean, deduplicate, aggregate into SQLite
services/api/
  main.py              FastAPI routes (read-only)
  db.py                parameterised SQLite access + small query cache
  analytics.py         pure calculation helpers
  test_analytics.py    unit checks
  smoke_test.py        end-to-end API checks
src/
  app/                 routes: overview, explorer, locations, forecast,
                       anomalies, basket, methodology
  components/          shell, charts, UI primitives, page modules
  lib/                 API client, formatting, types, navigation
public/geo/            DOSM state boundaries for the choropleth
```

## API

All routes are under `/api`; errors use `{"error": {"code", "message"}}`.

`/data/status`, `/data/sources`, `/products`, `/products/{code}`,
`/products/options`, `/products/categories`, `/prices/trends`,
`/prices/latest`, `/locations/states`, `/locations/compare`, `/forecast`,
`/anomalies`, `/anomalies/candidates`, `/basket/compare`, `/overview`.

## Analytical rules

- Prices are Ringgit (RM), kept at source precision. Non-positive or
  unparseable values are rejected; exact duplicate rows are removed.
- Monthly and state means are **unweighted means of premise-level
  observations**, with the observation count shown alongside.
- The current calendar month is incomplete, so it is labelled and excluded
  from every monthly comparison and chart. Premise-level "latest observations"
  still use the newest collection day.
- Year-on-year change uses the same month one year earlier, only for products
  with at least 500 observations in both months.
- Forecasts use a chronological split (last 3 months held out), report MAE,
  RMSE and MAPE for every candidate, and select the lowest-MAE model. The
  interval is ±1.96 × backtest RMSE. Estimates are always drawn and labelled
  differently from observations.
- Anomalies compare an observation with the same product and state over a
  7/30/90-day window, require at least a 15% deviation, and are always framed
  as "potential unusual observation" — never as wrongdoing.
- Basket totals are Σ(unit mean × quantity); missing products are reported
  and excluded, never priced at zero. Incomplete baskets are ranked separately.

## Tests

```powershell
.\.venv\Scripts\python.exe services/api/test_analytics.py   # 7 unit checks
npm run api                                                 # server must be up
.\.venv\Scripts\python.exe services/api/smoke_test.py       # API contract checks
npm run test:ui                                             # Playwright interaction checks
```

The first UI run needs the browser binary: `npx playwright install chromium`.

`npm run shots` regenerates desktop/mobile screenshots into `screens/` for
visual review.

## Attribution

PriceCatcher is published by data.gov.my (Ministry of Domestic Trade and
Department of Statistics Malaysia) under CC BY 4.0. State boundaries come from
the DOSM open geodata repository. This interface is an independent analytical
layer and is not an official government product. Retail observations are not a
substitute for DOSM's Consumer Price Index.
