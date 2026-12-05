"""Load the local SQLite analytical store into MySQL `retail_price_intelligence`.

This is the pre-deployment path: SQLite remains the local development store,
MySQL becomes the system of record and the API can read the same schema from it.

Usage:
  mysql -u root < db/mysql/schema.sql
  python db/mysql/load.py --user root [--raw-limit 200000]

Flags:
  --raw-limit N   load only the N most recent premise records (0 = all, the default)
  --skip-raw      load aggregates only (fast schema/API smoke test)
"""
from __future__ import annotations

import argparse
import os
import sqlite3
import sys
import time

import pymysql

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SQLITE = os.environ.get("PRICE_DB_PATH", os.path.join(ROOT, "data", "price_observatory.db"))
BATCH = 5000

TABLES_IN_DELETE_ORDER = [
    "price_anomalies",
    "price_records",
    "price_predictions",
    "obs_recent",
    "obs_daily",
    "obs_monthly",
    "obs_monthly_national",
    "premises",
    "items",
    "ingested_months",
    "`meta`",
    "data_sources",
    "products",
    "outlets",
]


def chunks(rows, size=BATCH):
    for i in range(0, len(rows), size):
        yield rows[i : i + size]


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default=os.environ.get("MYSQL_HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.environ.get("MYSQL_PORT", "3306")))
    parser.add_argument("--user", default=os.environ.get("MYSQL_USER", "root"))
    parser.add_argument("--password", default=os.environ.get("MYSQL_PASSWORD", ""))
    parser.add_argument("--database", default=os.environ.get("MYSQL_DATABASE", "retail_price_intelligence"))
    parser.add_argument("--raw-limit", type=int, default=0, help="0 loads every recent record")
    parser.add_argument("--skip-raw", action="store_true")
    args = parser.parse_args()

    if not os.path.exists(SQLITE):
        print(f"SQLite store not found: {SQLITE}", file=sys.stderr)
        return 1

    src = sqlite3.connect(f"file:{SQLITE}?mode=ro", uri=True)
    src.row_factory = sqlite3.Row
    dst = pymysql.connect(
        host=args.host,
        port=args.port,
        user=args.user,
        password=args.password,
        database=args.database,
        charset="utf8mb4",
        autocommit=False,
    )
    cur = dst.cursor()

    def q(sql: str, params=()):
        cur.execute(sql, params)

    print("clearing target tables…")
    q("SET FOREIGN_KEY_CHECKS=0")
    for table in TABLES_IN_DELETE_ORDER:
        q(f"TRUNCATE TABLE {table}")
    q("SET FOREIGN_KEY_CHECKS=1")

    started = time.time()

    # Products / items
    items = src.execute(
        "SELECT item_code, item, unit, item_group, item_category FROM items"
    ).fetchall()
    cur.executemany(
        "INSERT INTO products (product_id, product_code, product_name, category, unit)"
        " VALUES (%s, %s, %s, %s, %s)",
        [(r["item_code"], r["item_code"], r["item"], r["item_category"], r["unit"]) for r in items],
    )
    cur.executemany(
        "INSERT INTO items (item_code, item, unit, item_group, item_category)"
        " VALUES (%s, %s, %s, %s, %s)",
        [
            (r["item_code"], r["item"], r["unit"], r["item_group"], r["item_category"])
            for r in items
        ],
    )
    print(f"products/items: {len(items):,}")

    # Outlets / premises
    premises = src.execute(
        "SELECT premise_code, premise, address, premise_type, state, district FROM premises"
    ).fetchall()
    cur.executemany(
        "INSERT INTO outlets (outlet_id, outlet_code, outlet_name, state, district, address, premise_type)"
        " VALUES (%s, %s, %s, %s, %s, %s, %s)",
        [
            (r["premise_code"], r["premise_code"], r["premise"], r["state"], r["district"], r["address"], r["premise_type"])
            for r in premises
        ],
    )
    cur.executemany(
        "INSERT INTO premises (premise_code, premise, address, premise_type, state, district)"
        " VALUES (%s, %s, %s, %s, %s, %s)",
        [
            (r["premise_code"], r["premise"], r["address"], r["premise_type"], r["state"], r["district"])
            for r in premises
        ],
    )
    print(f"outlets/premises: {len(premises):,}")

    # Sources and metadata
    sources = src.execute(
        "SELECT source_id, source_name, dataset_name, source_url, last_updated,"
        " attribution, license, coverage, description FROM data_sources"
    ).fetchall()
    cur.executemany(
        "INSERT INTO data_sources (source_id, source_name, dataset_name, source_url,"
        " last_updated, attribution, license, coverage, description)"
        " VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)",
        [tuple(r) for r in sources],
    )
    print(f"data sources: {len(sources):,}")

    meta = src.execute("SELECT key, value FROM meta").fetchall()
    cur.executemany("INSERT INTO `meta` (`key`, `value`) VALUES (%s, %s)", [tuple(r) for r in meta])

    months = src.execute(
        "SELECT month, rows, duplicates, processed_at FROM ingested_months"
    ).fetchall()
    cur.executemany(
        "INSERT INTO ingested_months (month, row_count, duplicates, processed_at)"
        " VALUES (%s, %s, %s, %s)",
        [(r["month"], r["rows"], r["duplicates"], r["processed_at"]) for r in months],
    )
    print(f"meta keys: {len(meta):,} · months: {len(months):,}")

    # Aggregates
    for table, columns in {
        "obs_monthly": "item_code, state, month, avg_price, min_price, max_price, n_obs, n_premises",
        "obs_monthly_national": "item_code, month, avg_price, min_price, max_price, n_obs, n_premises",
        "obs_daily": "item_code, date, avg_price, n_obs",
    }.items():
        rows = src.execute(f"SELECT {columns} FROM {table}").fetchall()
        placeholders = ", ".join(["%s"] * len(columns.split(",")))
        for batch in chunks(rows):
            cur.executemany(
                f"INSERT INTO {table} ({columns}) VALUES ({placeholders})",
                [tuple(r) for r in batch],
            )
        print(f"{table}: {len(rows):,}")

    # Recent premise records + system-of-record price_records
    if args.skip_raw:
        print("raw records skipped (--skip-raw)")
    else:
        limit = f" LIMIT {int(args.raw_limit)}" if args.raw_limit > 0 else ""
        recent = src.execute(
            "SELECT date, premise_code, item_code, price FROM obs_recent ORDER BY date DESC"
            + limit
        ).fetchall()
        for batch in chunks(recent):
            cur.executemany(
                "INSERT INTO obs_recent (date, premise_code, item_code, price)"
                " VALUES (%s, %s, %s, %s)",
                [tuple(r) for r in batch],
            )
            cur.executemany(
                "INSERT IGNORE INTO price_records"
                " (product_id, outlet_id, observation_date, price, source_id)"
                " VALUES (%s, %s, %s, %s, 1)",
                [(r["item_code"], r["premise_code"], r["date"], r["price"]) for r in batch],
            )
        print(f"raw records: {len(recent):,}")

    dst.commit()
    cur.close()
    dst.close()
    src.close()
    print(f"loaded in {time.time() - started:.1f}s")
    return 0


if __name__ == "__main__":
    sys.exit(main())
