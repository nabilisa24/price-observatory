# Pre-deployment audit — results

Audit of The Price Observatory against the pre-deployment and legal/safety checklists.
Date: 5 December 2026. Dataset: PriceCatcher, Jul 2025 – Dec 2026.

## 1. Data pipeline and integrity

| Check | Result | Evidence |
|---|---|---|
| Schema verified against PriceCatcher | Pass | `date, premise_code, item_code, price`; lookups for item/unit/category, premise/state/district |
| Dates normalised, prices numeric | Pass | ISO dates; `float()`; non-positive/unparseable rejected and counted |
| Duplicates removed | Pass | exact duplicates on `(date, premise, item, price)`; zero found in this window |
| Unknown item codes | **Fixed** | 469,838 observations (268 undefined item codes) were entering aggregates. They are now excluded at ingest and removed from the existing store; raw CSVs untouched. Count recorded in `meta`. |
| `data_sources` table | **Fixed** | 4 rows: PriceCatcher, item/premise lookups, DOSM geodata, DOSM CPI reference, with URL, licence, coverage, data-through date and attribution |
| Empty / error states | Verified | Server error notices, client skeletons, empty states, partial-month label; no sample numbers |
| Fake timestamps | Verified | `latest_observation_date` and `processed_at` are measured; no invented update times |
| Migrations / indexes / FKs | Pass | SQLite additive migration (`etl/migrate.py`); MySQL DDL with InnoDB FKs, unique keys, indexes (`db/mysql/schema.sql`) |
| Backup / rollback | **Added** | `etl/backup.py` (`VACUUM INTO` + integrity check), `npm run backup`; MySQL `mysqldump` procedure and rollback in `docs/DEPLOYMENT.md` |

## 2. Analytics and ML

| Check | Result | Evidence |
|---|---|---|
| All models run server-side | **Fixed** | Seasonal naive, last value, OLS, ARIMA (statsmodels), Random Forest (scikit-learn), XGBoost run in `services/api/models.py`; browser receives values only |
| Anomaly methods server-side | **Fixed** | IQR, z-score and Isolation Forest (scikit-learn) in the API |
| Chronological split | Pass | last months held out; `test_size`/`train_size` returned; no shuffle |
| Baselines + metrics visible | Pass | MAE, RMSE, MAPE for every successful candidate in the UI |
| Model provenance | Pass | name, family, version, training period, generated date, library versions |
| Uncertainty intervals | Pass | ±1.96 × selected model's backtest RMSE, labelled as an estimate |
| ML validity | **Gated** | With 17 months, RF/XGBoost are displayed but marked "limited history" and cannot be selected until 24 training months |
| Basket missing items | Verified | excluded and reported, never RM 0.00; incomplete baskets ranked separately |
| Low price ≠ location | Verified | copy and observation counts next to every state mean |

## 3. API, security and performance

| Check | Result | Evidence |
|---|---|---|
| Secrets | Pass | environment variables only; `.env*` ignored except `.env.example`; no credentials in client bundles |
| Parameterised SQL | Pass | every user value bound; dynamic fragments are fixed allow-lists |
| Input validation | Pass | FastAPI `Query`/Pydantic limits, month regex, enumerated methods, basket max 40 |
| Error leakage | **Fixed** | unhandled errors logged server-side with a reference; generic response, no stack/SQL/path |
| Admin surface | Verified | none exists; documented that any future admin endpoint needs auth + rate limiting |
| Pagination / filtering | Pass | products paginated and filtered server-side; overview aggregation server-side |
| Caching | **Extended** | overview, status, candidates, locations and trends cached in-process; forecasts 120 s |
| Security headers | **Added** | `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` |
| MySQL support | **Validated** | schema + loader tested on MariaDB 10.4; full API smoke test passed against MySQL with a 50k raw sample |

## 4. Legal, attribution and safety

| Check | Result | Evidence |
|---|---|---|
| Open-data attribution | **Improved** | `data_sources` table drives the Methodology page; source lines on Explorer, Locations, Anomaly and Basket; footer and chart captions |
| No official crests / endorsement | Pass | custom wordmark; "independent, not an official product" on Methodology |
| Not a CPI replacement | Pass | stated in masthead note, methodology and several charts |
| Anomaly wording | **Fixed** | summary now "Potential unusual observations"; every row framed as a potential observation; no accusation of manipulation |
| PII / payments | Pass | no accounts, tracking, forms or payments; stated on Methodology |
| Limitations / caveats | Pass | Methodology covers coverage, means, missing data, forecast gates, anomaly ambiguity |

## 5. Frontend, UX and accessibility

| Check | Result | Evidence |
|---|---|---|
| Design tokens | Pass | palette in `globals.css`; DM Serif Display / DM Sans / IBM Plex Mono; tabular numerals |
| HCI principles | Pass | persistent nav + breadcrumbs, visible filters, feedback on every fetch, constraints, consistent patterns |
| Loading / empty / error | Pass | skeletons, empty states, `ErrorNotice`, route `loading.tsx`, `error.tsx`, 404 |
| Charts | Pass | ECharts tooltips, source captions, data tables, reduced-motion handling |
| Responsive | Pass | sidebar → drawer; tables scroll; charts reflow |
| Keyboard / focus | Pass | skip link, focus-visible ring, drawer `Escape`/auto-focus, labelled controls |
| Colour contrast | **Fixed** | muted text `#77746B` → `#6B685F` (4.98:1); warning text gets `#9E4E2E` (5.24:1); no meaning by colour alone |
| Reduced motion | Pass | global CSS plus ECharts animation disabled when requested |

## 6. Verification

- `npm run lint` — 0 errors, 0 warnings (Python venv excluded from ESLint).
- `npx tsc --noEmit` — clean.
- `npm run build` — clean production build.
- `services/api/test_analytics.py` — 7/7.
- `services/api/test_models.py` — 7/7 (chronological split, six candidates, ML gate, Isolation Forest).
- `services/api/smoke_test.py` — all endpoints, model table, Isolation Forest, source table, error shape.
- `npm run test:ui` — 16/16, including ARIMA visibility, ML gate and Isolation Forest.
- MySQL: schema applied, 50k raw rows loaded, full smoke test passed on port 8001.

## 7. Assumptions and remaining manual steps

1. **MySQL is validated, not live.** Production must run the full raw load (`db/mysql/load.py` without a limit), set `PRICE_DB_URL`, and re-run the smoke test. The local default remains SQLite.
2. **Hosting is not provisioned.** FastAPI needs persistent disk; configure HTTPS and a reverse proxy; set `API_URL`/`ALLOWED_ORIGINS`.
3. **DOSM geodata licence** is attributed but should be reviewed with the dataset owner before public redistribution of the GeoJSON.
4. **ML models are gated at 17 months.** Their metrics are real but not used for selection until 24 months exist. This is intentional; do not lower the gate without re-evaluating.
5. **Screenshots** use the Nov 2026 release. Regenerate with `npm run shots:portfolio` after the next ingest.
