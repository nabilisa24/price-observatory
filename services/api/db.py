"""SQLite access for the Price Observatory API.

The database is a local analytical store built by `etl/ingest.py` from the
PriceCatcher monthly CSV files. Every query is parameterised; the API never
accepts raw SQL from clients.
"""
from __future__ import annotations

import os
import sqlite3
import threading
import time
from typing import Any

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DB_PATH = os.environ.get(
    "PRICE_DB_PATH", os.path.join(ROOT, "data", "price_observatory.db")
)

_local = threading.local()


def connect() -> sqlite3.Connection:
    conn = getattr(_local, "conn", None)
    if conn is None:
        if not os.path.exists(DB_PATH):
            raise RuntimeError(
                f"Database not found at {DB_PATH}. Run `python etl/download.py` then `python etl/ingest.py`."
            )
        conn = sqlite3.connect(f"file:{DB_PATH}?mode=ro", uri=True, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA query_only=ON")
        _local.conn = conn
    return conn


def rows(sql: str, params: tuple | dict = ()) -> list[dict[str, Any]]:
    cur = connect().execute(sql, params)
    return [dict(r) for r in cur.fetchall()]


def row(sql: str, params: tuple | dict = ()) -> dict[str, Any] | None:
    return next(iter(rows(sql, params)), None)


def scalar(sql: str, params: tuple | dict = ()) -> Any:
    r = row(sql, params)
    return next(iter(r.values())) if r else None


_cache: dict[str, tuple[float, Any]] = {}
_cache_lock = threading.Lock()


def cached(key: str, ttl: int, fn, *args, **kwargs):
    """Small in-process cache for expensive read-only aggregations."""
    now = time.time()
    with _cache_lock:
        hit = _cache.get(key)
        if hit and now - hit[0] < ttl:
            return hit[1]
    value = fn(*args, **kwargs)
    with _cache_lock:
        _cache[key] = (now, value)
    return value


def meta() -> dict[str, str]:
    return {r["key"]: r["value"] for r in rows("SELECT key, value FROM meta")}


def months() -> list[str]:
    value = meta().get("months", "")
    return [m for m in value.split(",") if m]


def latest_month() -> str | None:
    return scalar("SELECT MAX(month) FROM obs_monthly_national")


def latest_date() -> str | None:
    return scalar("SELECT MAX(date) FROM obs_recent")
