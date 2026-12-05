"""The Price Observatory — analytics API.

Read-only FastAPI service over the local PriceCatcher analytical store.
All figures are computed from the ingested observations; nothing is seeded
or fabricated.
"""
from __future__ import annotations

import calendar
import datetime as dt
import logging
import os
import uuid
from typing import Literal

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

import db
from analytics import (
    describe,
    iqr_flags,
    month_add,
    month_label,
    ols_fit,
    pct_change,
    quantiles,
)
from models import forecast as run_forecast
from models import isolation_flags, warm_models

logger = logging.getLogger("price_observatory")
warm_models()

app = FastAPI(title="The Price Observatory API", version="1.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in os.environ.get(
            "ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
        ).split(",")
        if origin.strip()
    ],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


@app.get("/health")
def health_check():
    """Plain health endpoint for hosting platforms."""
    return {"ok": True}


@app.exception_handler(HTTPException)
async def http_error(_: Request, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"code": exc.status_code, "message": exc.detail}},
    )


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError):
    first = exc.errors()[0] if exc.errors() else {}
    field = ".".join(str(p) for p in first.get("loc", []) if p != "query")
    return JSONResponse(
        status_code=422,
        content={
            "error": {
                "code": 422,
                "message": f"Invalid input{f' for {field}' if field else ''}: {first.get('msg', 'validation failed')}",
            }
        },
    )


@app.exception_handler(Exception)
async def unhandled_error(_: Request, exc: Exception):
    reference = uuid.uuid4().hex[:8]
    logger.exception("Unhandled analytics error (reference %s)", reference)
    return JSONResponse(
        status_code=500,
        content={
            "error": {
                "code": 500,
                "message": "The analytics service could not complete this request.",
                "reference": reference,
            }
        },
    )


# --------------------------------------------------------------------------
# period helpers
# --------------------------------------------------------------------------
def _month_end(month: str) -> str:
    y, m = map(int, month.split("-"))
    return f"{month}-{calendar.monthrange(y, m)[1]:02d}"


def _months() -> list[str]:
    return db.months()


def _complete_months() -> list[str]:
    latest = db.latest_date()
    if not latest:
        return []
    return [m for m in _months() if _month_end(m) <= latest]


def _latest_complete() -> str:
    months = _complete_months()
    if not months:
        raise HTTPException(503, "No complete observation period is available yet.")
    return months[-1]


def _series_for_item(item_code: int, state: str | None, months: int) -> list[dict]:
    # Partial months are excluded so every plotted point is a complete period.
    cutoff = _latest_complete()
    sql = (
        "SELECT month, avg_price, min_price, max_price, n_obs, n_premises FROM obs_monthly_national"
        " WHERE item_code = ? AND month <= ?"
    )
    params: list = [item_code, cutoff]
    if state:
        sql = (
            "SELECT month, avg_price, min_price, max_price, n_obs, n_premises FROM obs_monthly"
            " WHERE item_code = ? AND month <= ? AND state = ?"
        )
        params.append(state)
    sql += " ORDER BY month"
    out = db.rows(sql, tuple(params))
    return out[-months:]


# --------------------------------------------------------------------------
# data status
# --------------------------------------------------------------------------
def _status() -> dict:
    meta = db.meta()
    months = _months()
    complete = _complete_months()
    latest_date = db.latest_date()
    if not months:
        raise HTTPException(503, "The analytical store is empty. Run the PriceCatcher ETL first.")
    totals = db.row(
        "SELECT SUM(n_obs) AS observations, COUNT(DISTINCT item_code) AS items FROM obs_monthly_national"
    ) or {}
    latest = complete[-1] if complete else months[-1]
    latest_obs = db.scalar("SELECT SUM(n_obs) FROM obs_monthly_national WHERE month = ?", (latest,))
    return {
        "dataset": "PriceCatcher (transactional retail price records)",
        "publisher": "Ministry of Domestic Trade and Department of Statistics Malaysia, via data.gov.my",
        "source_url": meta.get("source_url", "https://data.gov.my/data-catalogue/pricecatcher"),
        "license": meta.get("license", "CC BY 4.0"),
        "processed_at": meta.get("processed_at"),
        "latest_observation_date": latest_date,
        "months": months,
        "complete_months": complete,
        "latest_complete_month": latest,
        "latest_month_is_partial": bool(months and latest_date and latest_date[:7] == months[-1] and months[-1] not in complete),
        "products": db.scalar("SELECT COUNT(*) FROM items WHERE item_code > 0"),
        "premises": db.scalar(
            "SELECT COUNT(DISTINCT premise_code) FROM obs_recent WHERE date >= ? AND date <= ?",
            (f"{latest}-01", _month_end(latest)),
        ),
        "states": db.scalar(
            "SELECT COUNT(DISTINCT p.state) FROM obs_recent r"
            " JOIN premises p ON p.premise_code = r.premise_code"
            " WHERE r.date >= ? AND r.date <= ? AND p.state IS NOT NULL AND p.state <> ''",
            (f"{latest}-01", _month_end(latest)),
        ),
        "observations": totals.get("observations"),
        "observations_latest_month": latest_obs,
        "monitored_items_latest_month": db.scalar(
            "SELECT COUNT(DISTINCT item_code) FROM obs_monthly_national WHERE month = ?", (latest,)
        ),
    }


@app.get("/api/data/status")
def data_status():
    return db.cached("status", 120, _status)


@app.get("/api/data/sources")
def data_sources():
    meta = db.meta()
    recorded = db.rows(
        "SELECT source_id, source_name, dataset_name, source_url, last_updated,"
        " attribution, license, coverage, description FROM data_sources ORDER BY source_id"
    )
    return {
        "sources": recorded
        or [
            {
                "source_id": 1,
                "source_name": "Ministry of Domestic Trade (KPDN)",
                "dataset_name": "PriceCatcher: Transactional Records",
                "source_url": "https://data.gov.my/data-catalogue/pricecatcher",
                "description": "Daily retail price observations across Malaysia.",
                "license": meta.get("license", "CC BY 4.0"),
                "attribution": "Malaysia Open Data (data.gov.my), Ministry of Domestic Trade and DOSM.",
                "coverage": meta.get("months", "").replace(",", " to "),
                "last_updated": db.latest_date(),
            }
        ],
        "processing": {
            "ingested_months": meta.get("months", "").split(","),
            "processed_at": meta.get("processed_at"),
            "invalid_prices_rejected": True,
            "duplicate_rule": "Exact duplicates on (date, premise, item, price) removed.",
            "aggregation": "Geographic averages are unweighted means of premise-level observations in the period.",
            "excluded_unknown_item_observations": meta.get(
                "excluded_unknown_item_observations"
            ),
        },
    }


# --------------------------------------------------------------------------
# overview
# --------------------------------------------------------------------------
def _stable_index(complete: list[str]) -> list[dict]:
    n_months = len(complete)
    rows = db.rows(
        """
        WITH stable AS (
          SELECT item_code FROM obs_monthly_national
          WHERE month IN (%s)
          GROUP BY item_code
          HAVING COUNT(DISTINCT month) = ? AND MIN(n_obs) >= 50
        )
        SELECT month, AVG(avg_price) AS mean_item_price, COUNT(*) AS items
        FROM obs_monthly_national
        WHERE month IN (%s) AND item_code IN (SELECT item_code FROM stable)
        GROUP BY month ORDER BY month
        """
        % (",".join("?" * n_months), ",".join("?" * n_months)),
        tuple(complete) + (n_months,) + tuple(complete),
    )
    if not rows:
        return []
    base = rows[0]["mean_item_price"]
    for r in rows:
        r["value"] = round(r["mean_item_price"] / base * 100, 2) if base else None
        r["label"] = month_label(r["month"])
    return rows


def _overview() -> dict:
    status = _status()
    latest = _latest_complete()
    complete = _complete_months()
    reference = latest
    # prefer a year-on-year reference when a full year of history exists
    yoy = month_add(latest, -12)
    if yoy in complete:
        reference = yoy
    label = "year" if reference == yoy else "month"

    year_movers = db.rows(
        """
        SELECT n.item_code, i.item, i.unit, i.item_group, i.item_category,
               n.avg_price AS latest_price, p.avg_price AS reference_price,
               n.n_obs AS latest_obs, p.n_obs AS reference_obs
        FROM obs_monthly_national n
        JOIN obs_monthly_national p ON p.item_code = n.item_code AND p.month = ?
        JOIN items i ON i.item_code = n.item_code
        WHERE n.month = ? AND n.n_obs >= 500 AND p.n_obs >= 500 AND i.item_code > 0
        """,
        (reference, latest),
    )
    for r in year_movers:
        r["change_pct"] = pct_change(r["reference_price"], r["latest_price"])
        r["change_abs"] = r["latest_price"] - r["reference_price"]
    year_movers = [
        r for r in year_movers if r["change_pct"] is not None and abs(r["change_pct"]) <= 60
    ]

    headline = None
    if year_movers:
        headline = max(year_movers, key=lambda r: r["change_pct"])
        headline["series"] = _series_for_item(headline["item_code"], None, 18)
        for p in headline["series"]:
            p["label"] = month_label(p["month"])

    top_up = sorted(year_movers, key=lambda r: r["change_pct"], reverse=True)[:6]
    top_down = sorted(year_movers, key=lambda r: r["change_pct"])[:4]

    avg_price = db.scalar(
        "SELECT SUM(avg_price * n_obs) / SUM(n_obs) FROM obs_monthly_national WHERE month = ?",
        (latest,),
    )
    index = _stable_index(complete)

    geo_item = headline["item_code"] if headline else (top_up[0]["item_code"] if top_up else None)
    geo = _location_rows(geo_item, latest) if geo_item else {"states": [], "national": None}

    return {
        "status": status,
        "period": {
            "latest_complete_month": latest,
            "reference_month": reference,
            "comparison": f"{label} earlier",
            "months_included": len(complete),
        },
        "metrics": {
            "products": status["products"],
            "premises": status["premises"],
            "states": status["states"],
            "observations": status["observations"],
            "average_price": avg_price,
            "average_price_definition": (
                "Observation-weighted mean of all premise-level prices recorded in "
                f"{month_label(latest)}."
            ),
        },
        "headline": headline,
        "index": index,
        "movers": {"increases": top_up, "decreases": top_down},
        "geography": {
            "item_code": geo_item,
            "item": geo.get("item"),
            "month": latest,
            "states": geo["states"],
            "national": geo.get("national"),
        },
        "latest_observations": db.cached("latest_obs", 600, _latest_observations),
    }


def _latest_observations(limit: int = 10) -> list[dict]:
    latest = db.latest_date()
    if not latest:
        return []
    # Correlated lookup uses the (item_code, date) index and avoids sorting ~700k rows.
    rows = db.rows(
        """
        SELECT r.date, r.price,
               (SELECT p2.price FROM obs_recent p2
                WHERE p2.item_code = r.item_code AND p2.premise_code = r.premise_code
                  AND p2.date < r.date
                ORDER BY p2.date DESC LIMIT 1) AS previous_price,
               i.item, i.unit, p.premise, p.state, p.district, p.premise_type
        FROM obs_recent r
        JOIN items i ON i.item_code = r.item_code
        JOIN premises p ON p.premise_code = r.premise_code
        WHERE r.date = ?
        ORDER BY p.state, i.item
        LIMIT ?
        """,
        (latest, limit),
    )
    for r in rows:
        r["change_pct"] = pct_change(r["previous_price"], r["price"])
        r["change_abs"] = (
            r["price"] - r["previous_price"] if r["previous_price"] is not None else None
        )
    return rows


@app.get("/api/overview")
def overview():
    return db.cached("overview", 120, _overview)


# --------------------------------------------------------------------------
# products
# --------------------------------------------------------------------------
@app.get("/api/products/categories")
def categories():
    return {
        "categories": db.rows(
            "SELECT item_group AS group_name, COUNT(*) AS items FROM items"
            " WHERE item_code > 0 GROUP BY item_group ORDER BY item_group"
        )
    }


@app.get("/api/products/options")
def product_options():
    """Lightweight list used to populate product selectors (all monitored items)."""
    cutoff = _latest_complete()
    return {
        "items": db.rows(
            """
            SELECT i.item_code, i.item, i.unit, i.item_group,
                   COUNT(m.month) AS months,
                   COALESCE(SUM(m.n_obs), 0) AS observations
            FROM items i
            JOIN obs_monthly_national m
              ON m.item_code = i.item_code AND m.month <= ?
            WHERE i.item_code > 0
            GROUP BY i.item_code
            ORDER BY i.item_group, i.item
            """,
            (cutoff,),
        )
    }


@app.get("/api/products")
def products(
    q: str | None = Query(None, max_length=80),
    category: str | None = Query(None, max_length=80),
    state: str | None = Query(None, max_length=60),
    month: str | None = Query(None, pattern=r"^\d{4}-\d{2}$"),
    sort: Literal["name", "price_asc", "price_desc", "change_desc"] = "name",
    page: int = Query(1, ge=1, le=1000),
    page_size: int = Query(20, ge=5, le=100),
    include_empty: bool = False,
):
    latest = month or _latest_complete()
    reference = month_add(latest, -12)
    where = ["i.item_code > 0"]
    params: list = []
    if q:
        where.append("i.item LIKE ?")
        params.append(f"%{q.strip()}%")
    if category:
        where.append("i.item_group = ?")
        params.append(category)
    if not state:
        join = (
            "LEFT JOIN obs_monthly_national m ON m.item_code = i.item_code AND m.month = ?"
            " LEFT JOIN obs_monthly_national r ON r.item_code = i.item_code AND r.month = ?"
        )
        price_col = "m.avg_price"
        n_col = "m.n_obs"
        reference_col = "r.avg_price"
        period_params = [latest, reference]
    else:
        join = (
            "LEFT JOIN obs_monthly m ON m.item_code = i.item_code AND m.month = ? AND m.state = ?"
            " LEFT JOIN obs_monthly r ON r.item_code = i.item_code AND r.month = ? AND r.state = ?"
        )
        price_col = "m.avg_price"
        n_col = "m.n_obs"
        reference_col = "r.avg_price"
        period_params = [latest, state, reference, state]

    if not include_empty:
        where.append(f"{price_col} IS NOT NULL")
    where_sql = " AND ".join(where)

    order = {
        "name": "i.item ASC",
        "price_asc": f"{price_col} IS NULL, {price_col} ASC",
        "price_desc": f"{price_col} IS NULL, {price_col} DESC",
        "change_desc": (
            f"({reference_col} IS NULL OR {reference_col} = 0) ASC,"
            f" (({price_col} - {reference_col}) / {reference_col}) DESC"
        ),
    }[sort]
    total = db.scalar(
        f"SELECT COUNT(*) FROM items i {join} WHERE {where_sql}",
        tuple(period_params + params),
    )
    items = db.rows(
        f"""
        SELECT i.item_code, i.item, i.unit, i.item_group, i.item_category,
               {price_col} AS latest_price, {n_col} AS observations,
               {reference_col} AS reference_price
        FROM items i {join}
        WHERE {where_sql}
        ORDER BY {order}
        LIMIT ? OFFSET ?
        """,
        tuple(period_params + params + [page_size, (page - 1) * page_size]),
    )
    for it in items:
        it["change_pct"] = pct_change(it.pop("reference_price"), it["latest_price"])
    if state:
        national = {
            r["item_code"]: r["avg_price"]
            for r in db.rows(
                "SELECT item_code, avg_price FROM obs_monthly_national WHERE month = ?",
                (latest,),
            )
        }
        for it in items:
            it["national_price"] = national.get(it["item_code"])
            it["difference_pct"] = pct_change(it["national_price"], it["latest_price"])
    return {
        "month": latest,
        "reference_month": reference,
        "state": state,
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "pages": max(1, (total + page_size - 1) // page_size),
    }


@app.get("/api/products/{item_code}")
def product_detail(item_code: int, months: int = Query(18, ge=3, le=36)):
    item = db.row(
        "SELECT item_code, item, unit, item_group, item_category FROM items WHERE item_code = ?",
        (item_code,),
    )
    if not item:
        raise HTTPException(404, f"Product {item_code} was not found.")
    series = _series_for_item(item_code, None, months)
    if not series:
        raise HTTPException(404, f"No observations recorded for product {item_code}.")
    complete = _complete_months()
    latest = complete[-1]
    latest_row = next((r for r in series if r["month"] == latest), series[-1])
    prices = [r["avg_price"] for r in series]
    changes = [
        pct_change(series[i - 1]["avg_price"], series[i]["avg_price"])
        for i in range(1, len(series))
    ]
    changes = [c for c in changes if c is not None]
    yoy_month = month_add(latest_row["month"], -12)
    yoy_row = next((r for r in series if r["month"] == yoy_month), None)
    return {
        "item": item,
        "month": latest_row["month"],
        "latest_observation_date": db.scalar(
            "SELECT MAX(date) FROM obs_recent WHERE item_code = ?", (item_code,)
        ),
        "latest_price": latest_row["avg_price"],
        "series": series,
        "stats": {
            **describe(prices),
            "volatility_pct": describe(changes)["sd"] if changes else None,
            "observations": sum(r["n_obs"] for r in series),
            "min_observation_price": min(r["min_price"] for r in series),
            "max_observation_price": max(r["max_price"] for r in series),
        },
        "change_yoy_pct": pct_change(yoy_row["avg_price"], latest_row["avg_price"]) if yoy_row else None,
        "change_yoy_month": yoy_row["month"] if yoy_row else None,
    }


# --------------------------------------------------------------------------
# trends
# --------------------------------------------------------------------------
@app.get("/api/prices/trends")
def trends(
    item: int,
    months: int = Query(18, ge=3, le=36),
    granularity: Literal["monthly", "weekly", "daily"] = "monthly",
    state: str | None = Query(None, max_length=60),
):
    return db.cached(
        f"trends:{item}:{months}:{granularity}:{state}",
        300,
        _trends,
        item,
        months,
        granularity,
        state,
    )


def _trends(item: int, months: int, granularity: str, state: str | None):
    if granularity != "monthly" and state:
        raise HTTPException(
            400, "Daily and weekly series are available at national level only. Use monthly for a state."
        )
    if granularity == "monthly":
        series = _series_for_item(item, state, months)
        points = [{"period": r["month"], "label": month_label(r["month"]), "price": r["avg_price"], "n_obs": r["n_obs"]} for r in series]
        return {"item_code": item, "state": state, "granularity": "monthly", "points": points}

    daily = db.rows(
        "SELECT date, avg_price, n_obs FROM obs_daily WHERE item_code = ? ORDER BY date",
        (item,),
    )
    if granularity == "daily":
        points = [
            {"period": r["date"], "label": r["date"], "price": r["avg_price"], "n_obs": r["n_obs"]}
            for r in daily[-months * 31 :]
        ]
        return {"item_code": item, "state": None, "granularity": "daily", "points": points}

    buckets: dict[str, list[tuple[float, int]]] = {}
    for r in daily:
        d = dt.date.fromisoformat(r["date"])
        start = d - dt.timedelta(days=d.weekday())
        buckets.setdefault(start.isoformat(), []).append((r["avg_price"], r["n_obs"]))
    points = []
    for start in sorted(buckets):
        values = buckets[start]
        weighted = sum(p * n for p, n in values)
        counts = sum(n for _, n in values)
        points.append(
            {
                "period": start,
                "label": dt.date.fromisoformat(start).strftime("%d %b %Y"),
                "price": weighted / counts,
                "n_obs": counts,
            }
        )
    window = months * 31 / 7
    return {
        "item_code": item,
        "state": None,
        "granularity": "weekly",
        "points": points[-int(window) :],
    }


# --------------------------------------------------------------------------
# recent observations for one product
# --------------------------------------------------------------------------
@app.get("/api/prices/latest")
def latest_prices(item: int, limit: int = Query(25, ge=5, le=200)):
    item_row = db.row("SELECT item, unit FROM items WHERE item_code = ?", (item,))
    if not item_row:
        raise HTTPException(404, "Product not found.")
    rows = db.rows(
        """
        SELECT r.date, r.price, p.premise, p.state, p.district, p.premise_type
        FROM obs_recent r JOIN premises p ON p.premise_code = r.premise_code
        WHERE r.item_code = ?
        ORDER BY r.date DESC, p.state, p.premise
        LIMIT ?
        """,
        (item, limit),
    )
    return {"item": item_row, "observations": rows, "latest_date": db.latest_date()}


# --------------------------------------------------------------------------
# locations
# --------------------------------------------------------------------------
def _location_rows(item_code: int, month: str) -> dict:
    item = db.row("SELECT item, unit FROM items WHERE item_code = ?", (item_code,))
    states = db.rows(
        "SELECT state, avg_price, min_price, max_price, n_obs, n_premises FROM obs_monthly"
        " WHERE item_code = ? AND month = ? ORDER BY avg_price",
        (item_code, month),
    )
    national = db.row(
        "SELECT avg_price, min_price, max_price, n_obs, n_premises FROM obs_monthly_national"
        " WHERE item_code = ? AND month = ?",
        (item_code, month),
    )
    reference = national["avg_price"] if national else None
    for s in states:
        s["difference_pct"] = pct_change(reference, s["avg_price"])
        s["difference_abs"] = s["avg_price"] - reference if reference else None
    return {"item": item, "month": month, "states": states, "national": national}


@app.get("/api/locations/states")
def location_states():
    return {
        "states": db.rows(
            "SELECT state, COUNT(*) AS premises FROM premises"
            " WHERE state IS NOT NULL AND state <> '' GROUP BY state ORDER BY state"
        )
    }


@app.get("/api/locations/compare")
def locations_compare(
    item: int, month: str | None = Query(None, pattern=r"^\d{4}-\d{2}$")
):
    return db.cached(f"locations:{item}:{month}", 300, _locations_compare, item, month)


def _locations_compare(item: int, month: str | None):
    period = month or _latest_complete()
    if not db.scalar(
        "SELECT 1 FROM obs_monthly_national WHERE item_code = ? AND month = ?", (item, period)
    ):
        # Fall back to the latest complete month in which this product was observed,
        # rather than failing: some monitored items are not surveyed every month.
        fallback = db.scalar(
            "SELECT MAX(month) FROM obs_monthly_national WHERE item_code = ? AND month <= ?",
            (item, _latest_complete()),
        )
        if not fallback:
            raise HTTPException(404, "No observations for that product and period.")
        period = fallback
    data = _location_rows(item, period)
    data["item_code"] = item
    data["available_months"] = db.rows(
        "SELECT month, n_obs FROM obs_monthly_national WHERE item_code = ? AND month <= ?"
        " ORDER BY month DESC LIMIT 24",
        (item, _latest_complete()),
    )
    return data


# --------------------------------------------------------------------------
# forecast
# --------------------------------------------------------------------------
@app.get("/api/forecast")
def forecast(
    item: int,
    state: str | None = Query(None, max_length=60),
    horizon: int = Query(6, ge=1, le=12),
):
    return db.cached(
        f"forecast:{item}:{state}:{horizon}", 120, _forecast_impl, item, state, horizon
    )


def _forecast_impl(item: int, state: str | None, horizon: int):
    series = _series_for_item(item, state, 36)
    item_row = db.row("SELECT item, unit FROM items WHERE item_code = ?", (item,))
    if not item_row:
        raise HTTPException(404, "Product not found.")
    if len(series) < 14:
        return {
            "available": False,
            "reason": (
                f"Forecasting needs at least 14 monthly observations; this series has {len(series)}."
            ),
            "item": item_row,
            "state": state,
            "history": series,
        }
    y = [r["avg_price"] for r in series]
    model = run_forecast(y, horizon)
    ideal = ols_fit([float(i) for i in range(len(y))], y)
    points = []
    for i in range(1, horizon + 1):
        month = month_add(series[-1]["month"], i)
        value = max(0.01, model["predicted"][i - 1])
        points.append(
            {
                "month": month,
                "label": month_label(month),
                "predicted_price": value,
                "lower_interval": max(0.0, value - model["interval"]),
                "upper_interval": value + model["interval"],
            }
        )
    return {
        "available": True,
        "item": item_row,
        "state": state,
        "generated_at": dt.datetime.now().isoformat(timespec="seconds"),
        "history": [
            {"month": r["month"], "label": month_label(r["month"]), "price": r["avg_price"], "n_obs": r["n_obs"]}
            for r in series
        ],
        "forecast": points,
        "model": model["selected_model"],
        "model_family": model["family"],
        "model_version": "1.1.0",
        "library_versions": model["library_versions"],
        "training_period": {
            "start": series[0]["month"],
            "end": series[-1]["month"],
            "months": len(series),
        },
        "backtest": {
            "test_size_months": model["test_size_months"],
            "train_size_months": model["train_size_months"],
            "metrics": model["metrics"],
        },
        "skipped_models": model["skipped"],
        "interval_note": (
            "Prediction interval is ±1.96 × the selected model's backtest RMSE. "
            "It is an estimate, not a market price."
        ),
        "trend_slope_per_month": ideal[0],
    }


# --------------------------------------------------------------------------
# anomalies
# --------------------------------------------------------------------------
@app.get("/api/anomalies")
def anomalies(
    item: int | None = None,
    method: Literal["iqr", "zscore", "isolation_forest"] = "iqr",
    window: int = Query(30, ge=7, le=90),
    limit: int = Query(40, ge=5, le=200),
):
    return db.cached(f"anomalies:{item}:{method}:{window}:{limit}", 300, _anomalies, item, method, window, limit)


def _anomalies(item, method, window, limit) -> dict:
    item_row = None
    if item is None:
        item = db.scalar(
            "SELECT item_code FROM obs_recent GROUP BY item_code ORDER BY COUNT(*) DESC LIMIT 1"
        )
    if item:
        item_row = db.row(
            "SELECT item_code, item, unit, item_group FROM items WHERE item_code = ?", (item,)
        )
    if not item_row:
        return {"available": False, "reason": "No observations are available.", "observations": []}

    latest = db.latest_date()
    cutoff = (
        (dt.date.fromisoformat(latest) - dt.timedelta(days=window)).isoformat()
        if latest
        else None
    )
    snapshots = db.rows(
        """
        SELECT r.date, r.price, r.premise_code,
               p.premise, p.state, p.district, p.premise_type
        FROM obs_recent r JOIN premises p ON p.premise_code = r.premise_code
        WHERE r.item_code = ? AND r.date >= ?
          AND p.state IS NOT NULL AND p.state <> ''
        """,
        (item, cutoff),
    )

    groups: dict[str, list[dict]] = {}
    for s in snapshots:
        groups.setdefault(s["state"], []).append(s)

    flagged: list[dict] = []
    for state, obs in groups.items():
        prices = [o["price"] for o in obs]
        if len(prices) < 12:
            continue
        if method == "iqr":
            lower, q1, q3, upper = iqr_flags(prices)
            med = quantiles(prices)[1]
            spread = q3 - q1
            for o in obs:
                if spread <= 0 or not med:
                    continue
                outside = o["price"] < lower or o["price"] > upper
                relative = abs(o["price"] - med) / med
                if outside and relative >= 0.15:
                    beyond = lower - o["price"] if o["price"] < lower else o["price"] - upper
                    flagged.append(
                        {
                            **o,
                            "state_median": med,
                            "lower_bound": max(0.0, lower),
                            "upper_bound": upper,
                            "score": beyond / spread,
                            "score_label": "IQR distance",
                            "context_observations": len(prices),
                        }
                    )
        elif method == "zscore":
            values = describe(prices)
            if not values["sd"] or not values["median"]:
                continue
            for o in obs:
                z = (o["price"] - values["mean"]) / values["sd"]
                relative = abs(o["price"] - values["median"]) / values["median"]
                if abs(z) >= 3 and relative >= 0.15:
                    flagged.append(
                        {
                            **o,
                            "state_median": values["median"],
                            "lower_bound": max(0.0, values["mean"] - 3 * values["sd"]),
                            "upper_bound": values["mean"] + 3 * values["sd"],
                            "score": abs(z),
                            "score_label": "z-score",
                            "context_observations": len(prices),
                        }
                    )
        else:
            # Isolation Forest (scikit-learn) over the state's price distribution.
            if len(prices) < 20:
                continue
            med = quantiles(prices)[1]
            lower, _, _, upper = iqr_flags(prices)
            labels, scores = isolation_flags(prices)
            for o, label, score in zip(obs, labels, scores):
                relative = abs(o["price"] - med) / med if med else 0
                outside = o["price"] < lower or o["price"] > upper
                if label == -1 and outside and relative >= 0.15:
                    flagged.append(
                        {
                            **o,
                            "state_median": med,
                            "lower_bound": max(0.0, lower),
                            "upper_bound": upper,
                            "score": score,
                            "score_label": "Isolation Forest",
                            "context_observations": len(prices),
                        }
                    )

    flagged.sort(key=lambda o: o["score"], reverse=True)
    direction = {
        "high": sum(1 for o in flagged if o["price"] > o["upper_bound"]),
        "low": sum(1 for o in flagged if o["price"] < o["lower_bound"]),
    }
    return {
        "available": True,
        "item": item_row,
        "method": method,
        "window_days": window,
        "period": {"end": db.latest_date(), "start": cutoff},
        "observations_considered": len(snapshots),
        "flagged_total": len(flagged),
        "direction": direction,
        "states_covered": len(groups),
        "observations": flagged[:limit],
        "caveat": (
            "A statistical outlier is not evidence of wrongdoing. Prices can differ because of "
            "quality, package size, outlet type, local supply or data-entry error."
        ),
    }


@app.get("/api/anomalies/candidates")
def anomaly_candidates():
    return db.cached(
        "anomaly_candidates",
        600,
        lambda: {
            "items": db.rows(
                """
                SELECT i.item_code, i.item, i.unit, COUNT(*) AS observations
                FROM obs_recent r JOIN items i ON i.item_code = r.item_code
                GROUP BY i.item_code ORDER BY observations DESC LIMIT 60
                """
            )
        },
    )


# --------------------------------------------------------------------------
# grocery basket
# --------------------------------------------------------------------------
class BasketItem(BaseModel):
    item_code: int
    quantity: float = Field(default=1, gt=0, le=100)


class BasketRequest(BaseModel):
    items: list[BasketItem] = Field(min_length=1, max_length=40)
    month: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}$")


@app.post("/api/basket/compare")
def basket_compare(payload: BasketRequest):
    month = payload.month or _latest_complete()
    codes = [i.item_code for i in payload.items]
    placeholders = ",".join("?" * len(codes))
    prices = db.rows(
        f"""
        SELECT m.item_code, m.state, m.avg_price, m.n_obs, m.n_premises,
               i.item, i.unit
        FROM obs_monthly m JOIN items i ON i.item_code = m.item_code
        WHERE m.month = ? AND m.item_code IN ({placeholders})
        """,
        tuple([month] + codes),
    )
    by_state: dict[str, dict[int, dict]] = {}
    for p in prices:
        by_state.setdefault(p["state"], {})[p["item_code"]] = p

    quantities = {i.item_code: i.quantity for i in payload.items}
    names = {p["item_code"]: p["item"] for p in prices}
    units = {p["item_code"]: p["unit"] for p in prices}
    results = []
    for state, available in by_state.items():
        total = 0.0
        covered = []
        for code, qty in quantities.items():
            if code in available:
                total += available[code]["avg_price"] * qty
                covered.append(
                    {
                        "item_code": code,
                        "item": available[code]["item"],
                        "unit": available[code]["unit"],
                        "quantity": qty,
                        "unit_price": available[code]["avg_price"],
                        "line_total": available[code]["avg_price"] * qty,
                        "observations": available[code]["n_obs"],
                        "premises": available[code]["n_premises"],
                    }
                )
        results.append(
            {
                "state": state,
                "total": total,
                "items_covered": len(covered),
                "items_expected": len(quantities),
                "complete": len(covered) == len(quantities),
                "missing": sorted(
                    [
                        {"item_code": c, "item": names.get(c), "unit": units.get(c)}
                        for c in quantities
                        if c not in available
                    ],
                    key=lambda m: m["item"] or "",
                ),
                "lines": covered,
            }
        )
    if not results:
        raise HTTPException(404, "No observations found for this basket in the selected period.")
    results.sort(key=lambda r: (not r["complete"], r["total"]))
    reference = next((r for r in results if r["complete"]), results[0])
    for r in results:
        r["difference_pct"] = pct_change(reference["total"], r["total"])
    return {
        "month": month,
        "reference_state": reference["state"],
        "reference_note": "Reference is the lowest complete basket total in the selected period.",
        "results": results,
    }


@app.get("/api/health")
def health():
    return {"ok": db.scalar("SELECT COUNT(*) FROM items") is not None}
