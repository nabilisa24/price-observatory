# The Price Observatory

**Malaysian retail-price intelligence, built on 29.9 million defined PriceCatcher observations.**

An editorial data product for exploring what everyday goods actually cost: historical trends,
state-by-state differences, backtested forecasts, statistical outliers and grocery basket totals.
Every figure is computed from the published dataset — nothing is seeded, mocked or hard-coded.

![Overview](docs/overview.png)

Built with Next.js 16, React 19, TypeScript, Tailwind CSS 4 and Apache ECharts on the front end;
Python, FastAPI and SQLite/MySQL for the analytical store, with NumPy, Pandas, scikit-learn,
Statsmodels and XGBoost for the server-side models.

---

## The product

The design brief was an economic research publication that happens to be interactive — not a SaaS
dashboard. Warm paper, a serif masthead, tabular monospace figures, thin rules instead of cards, and
one clear lead story computed from the latest data.

![The lead story and price movement](docs/overview-lead.png)

The homepage lead is not hard-coded. It selects the largest year-on-year change among products with
at least 500 observations in both months, then draws the national monthly series and states the
period and observation counts.

| Price Explorer | Location Comparison |
|---|---|
| ![Price Explorer](docs/explorer.png) | ![Location Comparison](docs/locations.png) |
| **Price Forecast** | **Anomaly Watch** |
| ![Price Forecast](docs/forecast.png) | ![Anomaly Watch](docs/anomalies.png) |

**Grocery Basket** — real state totals, with missing products reported rather than priced at zero:

![Grocery Basket](docs/basket.png)

**Responsive** — the analytical tables scroll, the navigation collapses, charts reflow:

<img src="docs/mobile.png" width="330" alt="Mobile overview" />

## What it does

- **Overview** — computed lead story, compact metrics, movers, composition-stable index, interactive
  price movement (product / 6–18 month window / monthly–weekly–daily / CSV export), map and latest
  premise-level records.
- **Price Explorer** — search 796 items, filter by category, state and month, sort, paginate, and open
  a full product history with volatility, single-record extremes and recent outlet observations.
- **Location Comparison** — one product, one month, 16 states, with the national reference stated, the
  percentage difference formula shown, and observation/premise counts beside every mean.
- **Price Forecast** — chronological backtest of seasonal naive, last value, OLS trend, ARIMA,
  random forest and XGBoost, with MAE/RMSE/MAPE, model provenance and a 95% interval drawn separately
  from observed history.
- **Anomaly Watch** — IQR, z-score and Isolation Forest screening per product and state, 7/30/90-day
  windows, the expected range, deviation and context count. Always labelled
  *potential unusual observation*.
- **Grocery Basket** — add products and quantities, compare 16 states, see which lines contribute,
  which are missing, and the observation date behind each price.
- **Methodology & Data** — sources, processing rules, aggregation definitions, model limits and
  attribution, written to be auditable rather than promotional.

## How the data is handled

The dataset is [PriceCatcher](https://data.gov.my/data-catalogue/pricecatcher), collected by
Malaysia's Ministry of Domestic Trade and published under CC BY 4.0.

- **Ingestion:** monthly CSVs and the official item/premise lookups are streamed into SQLite
  (stdlib only). Dates are normalised, prices cast to numbers, non-positive values rejected, exact
  duplicates removed, and every processing run recorded. Item codes with no official lookup
  definition are excluded from aggregates — 469,838 observations in this window — because a product
  without a name and unit cannot be compared responsibly.
- **Coverage:** Jul 2025 – Dec 2026 · 29,863,610 defined observations · 17 complete months.
- **Partial months are excluded** from every monthly comparison and chart. The current month is still
  being collected, so it is labelled and only used for premise-level "latest observations".
- **Means are unweighted means of premise-level observations**, with the count shown. State means do
  not claim to represent every outlet.
- **Forecasts** never use a random split. The last months are held out, predicted in order, and scored
  with MAE, RMSE and MAPE. Seasonal naive, last value, OLS trend, ARIMA, random forest and XGBoost are
  all evaluated server-side; machine-learning candidates need 24 training months before they are
  eligible, so a short window selects an explainable model and says why.
- **Isolation Forest** joins IQR and z-score as an anomaly screen, always paired with a 15% deviation
  guard. Anomalies are screening signals, not evidence of wrongdoing.
- **Missing basket lines are never zero.** They are excluded and reported per state.
- **Attribution and provenance** live in the `data_sources` table (PriceCatcher, item/premise lookups,
  DOSM geodata, DOSM CPI reference) and are rendered on the Methodology page.

## Architecture

```mermaid
flowchart LR
  A[data.gov.my<br/>PriceCatcher CSVs] --> B[ETL<br/>Python stdlib]
  B --> C[(SQLite / MySQL<br/>observations + aggregates)]
  C --> D[FastAPI + NumPy / Pandas<br/>ARIMA, RF, XGBoost,<br/>Isolation Forest]
  D --> E[Next.js<br/>server rendering + client charts]
  E --> F[Browser<br/>ECharts, tables, map]
```

The frontend never performs analytical calculations or model inference. Ingestion, ML/analytics, API
and UI are separate layers, and the API is read-only.

## Run it locally

Prerequisites: Node 20+, Python 3.11+.

```powershell
npm install

python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r services/api/requirements.txt

python etl/download.py --from 2025-07
python etl/ingest.py

npm run api    # terminal A — FastAPI on :8000
npm run dev    # terminal B — Next.js on :3000
```

`data/` is intentionally not committed: the source CSVs are ~800 MB and the SQLite store ~600 MB.
`npm run etl` rebuilds them locally. `API_URL` can be set in `.env.local` (see `.env.example`).
`npm run migrate` applies additive schema changes, refreshes attribution and enforces item integrity
on an existing store.

MySQL is the production path: `db/mysql/schema.sql` plus `db/mysql/load.py` load the same read model
into `retail_price_intelligence`, and `PRICE_DB_URL` switches the API. The schema, foreign keys,
indexes, backup and rollback procedures are documented in [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

```powershell
npm run backup   # integrity-checked SQLite snapshot before ETL/deploy
```

## Tests

```powershell
.\.venv\Scripts\python.exe services/api/test_analytics.py   # 7 calculation checks
.\.venv\Scripts\python.exe services/api/test_models.py      # model/backtest checks
.\.venv\Scripts\python.exe services/api/smoke_test.py       # every endpoint
npm run test:ui                                             # 16 Playwright interaction checks
npm run lint && npx tsc --noEmit && npm run build
```

The API smoke test also runs against a MySQL-backed instance by setting `PRICE_API_BASE`.
The UI checks cover product/window changes updating charts, filtering, basket comparison, method
switching, forecast horizons and the mobile navigation. Screenshots are regenerated with
`npm run shots:portfolio` against a production build.

## Limits and next steps

The full checklist results and residual deployment work are recorded in
[`docs/AUDIT.md`](docs/AUDIT.md). The runbook for MySQL, backups and rollback is
[`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

- **Not deployed.** The API needs a host with persistent disk for the ~600 MB store; Vercel alone
  cannot run FastAPI or hold the database. A single-host Docker Compose stack (Caddy + Next + FastAPI
  + SQLite) is ready in [`deploy/`](deploy/README.md); provisioning the server is the remaining step.
- **MySQL is validated, not live.** The schema and loader were exercised against MariaDB 10.4 with a
  50k raw sample, and the full smoke test passed against it. A full raw load and a production DSN are
  the remaining deployment steps.
- **Machine-learning forecasts are gated.** Random forest and XGBoost are evaluated and displayed, but
  with 17 monthly points they are marked "limited history" and cannot be selected; 24 training months
  are required. ARIMA is eligible and competes with the baselines.
- Source data contains genuine entry errors (for example a RM 6,049 shallot record). They are kept,
  not silently deleted, and surfaced by Anomaly Watch — the product is built to show the evidence.
- Official inflation requires DOSM's CPI, which this platform explicitly does not replace.

## Attribution

PriceCatcher data: Malaysia Open Data (data.gov.my), Ministry of Domestic Trade and Department of
Statistics Malaysia, CC BY 4.0. State boundaries: DOSM open geodata. This is an independent
analytical interface, not an official government product.
