"""Database access for the Price Observatory API.

The default is the local SQLite analytical store built by `etl/ingest.py`.
Set `PRICE_DB_URL` to a MySQL/MariaDB DSN to read the same schema from the
`retail_price_intelligence` database instead:

    PRICE_DB_URL=mysql://user:password@127.0.0.1:3306/retail_price_intelligence

Every query is parameterised; the API never accepts raw SQL from clients.
"""
from __future__ import annotations

import os
import sqlite3
import threading
import time
from typing import Any
from urllib.parse import unquote, urlparse

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DB_PATH = os.environ.get(
    "PRICE_DB_PATH", os.path.join(ROOT, "data", "price_observatory.db")
)
DB_URL = os.environ.get("PRICE_DB_URL", f"sqlite:///{DB_PATH}")

_local = threading.local()


def _is_mysql() -> bool:
    return DB_URL.startswith(("mysql://", "mysql+pymysql://", "mariadb://"))


def _mysql_dsn() -> dict:
    parsed = urlparse(DB_URL.replace("mysql+pymysql://", "mysql://").replace("mariadb://", "mysql://"))
    return {
        "host": parsed.hostname or "127.0.0.1",
        "port": parsed.port or 3306,
        "user": unquote(parsed.username or "root"),
        "password": unquote(parsed.password or ""),
        "database": parsed.path.lstrip("/") or "retail_price_intelligence",
    }


def connect():
    conn = getattr(_local, "conn", None)
    if conn is None:
        if _is_mysql():
            import pymysql
            from pymysql.cursors import DictCursor

            conn = pymysql.connect(
                **_mysql_dsn(),
                cursorclass=DictCursor,
                autocommit=True,
                charset="utf8mb4",
                connect_timeout=10,
                read_timeout=120,
            )
        else:
            if not os.path.exists(DB_PATH):
                raise RuntimeError(
                    f"Database not found at {DB_PATH}. Run `python etl/download.py` then `python etl/ingest.py`."
                )
            conn = sqlite3.connect(
                f"file:{DB_PATH}?mode=ro", uri=True, check_same_thread=False
            )
            conn.row_factory = sqlite3.Row
            conn.execute("PRAGMA query_only=ON")
        _local.conn = conn
    return conn


def _translate(sql: str) -> str:
    """The API writes `?` placeholders; PyMySQL expects `%s`."""
    return sql.replace("?", "%s") if _is_mysql() else sql


def _execute(sql: str, params: tuple | dict):
    conn = connect()
    if _is_mysql():
        cur = conn.cursor()
        cur.execute(_translate(sql), params or ())
        return cur
    return conn.execute(sql, params or ())


def rows(sql: str, params: tuple | dict = ()) -> list[dict[str, Any]]:
    cur = _execute(sql, params)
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
    return {r["key"]: r["value"] for r in rows("SELECT `key`, `value` FROM meta")}


def months() -> list[str]:
    value = meta().get("months", "")
    return [m for m in value.split(",") if m]


def latest_month() -> str | None:
    return scalar("SELECT MAX(month) FROM obs_monthly_national")


def latest_date() -> str | None:
    value = scalar("SELECT MAX(date) FROM obs_recent")
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return value
