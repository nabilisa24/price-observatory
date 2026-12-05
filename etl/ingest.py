"""Ingest PriceCatcher CSVs into the local SQLite analytical store.

Stdlib only (csv + sqlite3) so it runs on a bare Python install.

Rules applied (PRD s.13):
  * observation dates normalised to YYYY-MM-DD, invalid dates rejected
  * prices cast to float, non-positive prices rejected and counted
  * exact duplicates on (date, premise_code, item_code, price) removed
  * unknown premises / items excluded from geographical aggregates
  * source attribution and processing date stored in `meta`
"""
from __future__ import annotations

import calendar
import csv
import datetime as dt
import glob
import os
import sqlite3
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "data", "raw")
DB = os.path.join(ROOT, "data", "price_observatory.db")
RECENT_DAYS = 90

SCHEMA = """
CREATE TABLE IF NOT EXISTS items (
  item_code     INTEGER PRIMARY KEY,
  item          TEXT NOT NULL,
  unit          TEXT,
  item_group    TEXT,
  item_category TEXT
);
CREATE TABLE IF NOT EXISTS premises (
  premise_code INTEGER PRIMARY KEY,
  premise      TEXT,
  address      TEXT,
  premise_type TEXT,
  state        TEXT,
  district     TEXT
);
CREATE TABLE IF NOT EXISTS obs_monthly (
  item_code INTEGER NOT NULL,
  state     TEXT NOT NULL,
  month     TEXT NOT NULL,
  avg_price REAL NOT NULL,
  min_price REAL NOT NULL,
  max_price REAL NOT NULL,
  n_obs     INTEGER NOT NULL,
  n_premises INTEGER NOT NULL,
  PRIMARY KEY (item_code, state, month)
);
CREATE TABLE IF NOT EXISTS obs_monthly_national (
  item_code INTEGER NOT NULL,
  month     TEXT NOT NULL,
  avg_price REAL NOT NULL,
  min_price REAL NOT NULL,
  max_price REAL NOT NULL,
  n_obs     INTEGER NOT NULL,
  n_premises INTEGER NOT NULL,
  PRIMARY KEY (item_code, month)
);
CREATE TABLE IF NOT EXISTS obs_daily (
  item_code INTEGER NOT NULL,
  date      TEXT NOT NULL,
  avg_price REAL NOT NULL,
  n_obs     INTEGER NOT NULL,
  PRIMARY KEY (item_code, date)
);
CREATE TABLE IF NOT EXISTS obs_recent (
  date         TEXT NOT NULL,
  premise_code INTEGER NOT NULL,
  item_code    INTEGER NOT NULL,
  price        REAL NOT NULL,
  UNIQUE (date, premise_code, item_code)
);
CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT
);
CREATE TABLE IF NOT EXISTS ingested_months (
  month        TEXT PRIMARY KEY,
  rows         INTEGER,
  duplicates   INTEGER,
  processed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_monthly_state  ON obs_monthly (state, month);
CREATE INDEX IF NOT EXISTS idx_national_month ON obs_monthly_national (month);
CREATE INDEX IF NOT EXISTS idx_recent_item    ON obs_recent (item_code, date);
CREATE INDEX IF NOT EXISTS idx_recent_date    ON obs_recent (date);
"""


def load_lookups(conn: sqlite3.Connection) -> None:
    with open(os.path.join(RAW, "lookup_item.csv"), encoding="utf-8-sig") as f:
        rows = [
            (r["item_code"], r["item"], r["unit"], r["item_group"], r["item_category"])
            for r in csv.DictReader(f)
            if r["item_code"].lstrip("-").isdigit()
        ]
    conn.executemany("INSERT OR REPLACE INTO items VALUES (?,?,?,?,?)", rows)
    with open(os.path.join(RAW, "lookup_premise.csv"), encoding="utf-8-sig") as f:
        rows = [
            (r["premise_code"], r["premise"], r["address"], r["premise_type"], r["state"], r["district"])
            for r in csv.DictReader(f)
            if r["premise_code"].lstrip("-").isdigit()
        ]
    conn.executemany("INSERT OR REPLACE INTO premises VALUES (?,?,?,?,?,?)", rows)
    print(f"lookups: {len(rows)} premises", flush=True)


def month_files() -> list[str]:
    return sorted(glob.glob(os.path.join(RAW, "pricecatcher_*.csv")))


def ingest_month(conn: sqlite3.Connection, path: str, cutoff: str) -> dict[str, int]:
    month = os.path.basename(path)[len("pricecatcher_"):-4]
    stats = {"rows": 0, "bad_date": 0, "bad_price": 0}

    conn.execute("DROP TABLE IF EXISTS staging")
    conn.execute("CREATE TABLE staging (date TEXT, premise_code INTEGER, item_code INTEGER, price REAL)")
    batch: list[tuple] = []

    with open(path, encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            stats["rows"] += 1
            try:
                day = dt.date.fromisoformat(r["date"].strip()).isoformat()
            except (ValueError, AttributeError):
                stats["bad_date"] += 1
                continue
            try:
                price = float(r["price"])
            except (TypeError, ValueError):
                stats["bad_price"] += 1
                continue
            if not price > 0:
                stats["bad_price"] += 1
                continue
            try:
                premise = int(r["premise_code"])
                item = int(r["item_code"])
            except (TypeError, ValueError):
                stats["bad_price"] += 1
                continue
            batch.append((day, premise, item, price))
            if len(batch) >= 100_000:
                conn.executemany("INSERT INTO staging VALUES (?,?,?,?)", batch)
                batch.clear()
    if batch:
        conn.executemany("INSERT INTO staging VALUES (?,?,?,?)", batch)

    # exact duplicate removal on the natural key including price
    conn.execute(
        "CREATE TABLE staging_dedup AS "
        "SELECT DISTINCT date, premise_code, item_code, price FROM staging"
    )
    before = conn.execute("SELECT COUNT(*) FROM staging").fetchone()[0]
    after = conn.execute("SELECT COUNT(*) FROM staging_dedup").fetchone()[0]
    stats["duplicates"] = before - after

    conn.execute(
        """
        INSERT OR REPLACE INTO obs_monthly
        SELECT s.item_code, p.state, ?, AVG(s.price), MIN(s.price), MAX(s.price),
               COUNT(*), COUNT(DISTINCT s.premise_code)
        FROM staging_dedup s JOIN premises p ON p.premise_code = s.premise_code
        WHERE p.state IS NOT NULL AND p.state <> ''
        GROUP BY s.item_code, p.state
        """,
        (month,),
    )
    conn.execute(
        """
        INSERT OR REPLACE INTO obs_monthly_national
        SELECT item_code, ?, AVG(price), MIN(price), MAX(price), COUNT(*),
               COUNT(DISTINCT premise_code)
        FROM staging_dedup GROUP BY item_code
        """,
        (month,),
    )
    conn.execute(
        """
        INSERT OR REPLACE INTO obs_daily
        SELECT item_code, date, AVG(price), COUNT(*)
        FROM staging_dedup GROUP BY item_code, date
        """
    )
    conn.execute(
        "INSERT OR IGNORE INTO obs_recent SELECT date, premise_code, item_code, price "
        "FROM staging_dedup WHERE date >= ?",
        (cutoff,),
    )
    conn.execute("DROP TABLE staging")
    conn.execute("DROP TABLE staging_dedup")
    stats["month"] = month  # type: ignore[assignment]
    return stats


def recent_cutoff() -> str:
    """Last 90 days of the dataset itself, so a late run does not empty the raw window."""
    latest = os.path.basename(month_files()[-1])[len("pricecatcher_"):-4]
    year, month = map(int, latest.split("-"))
    last_day = dt.date(year, month, calendar.monthrange(year, month)[1])
    return (last_day - dt.timedelta(days=RECENT_DAYS)).isoformat()


def main() -> int:
    os.makedirs(os.path.dirname(DB), exist_ok=True)
    conn = sqlite3.connect(DB)
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA synchronous=OFF")
    conn.executescript(SCHEMA)
    load_lookups(conn)
    conn.commit()

    done = {r[0] for r in conn.execute("SELECT month FROM ingested_months")}

    cutoff = recent_cutoff()
    for path in month_files():
        month = os.path.basename(path)[len("pricecatcher_"):-4]
        if month in done:
            print(f"skip {month} (already ingested)", flush=True)
            continue
        started = time.time()
        stats = ingest_month(conn, path, cutoff)
        conn.execute(
            "INSERT OR REPLACE INTO ingested_months VALUES (?,?,?,?)",
            (month, stats["rows"], stats["duplicates"], dt.datetime.now().isoformat(timespec="seconds")),
        )
        conn.commit()
        print(
            f"{month}: {stats['rows']:,} rows, {stats['duplicates']:,} dup, "
            f"{stats['bad_price']:,} bad price, {time.time()-started:.1f}s",
            flush=True,
        )

    months = [row[0] for row in conn.execute("SELECT month FROM ingested_months ORDER BY month")]
    conn.execute("INSERT OR REPLACE INTO meta VALUES ('months', ?)", (",".join(months),))
    conn.execute("INSERT OR REPLACE INTO meta VALUES ('processed_at', ?)", (dt.datetime.now().isoformat(timespec="seconds"),))
    conn.execute("INSERT OR REPLACE INTO meta VALUES ('source_url', 'https://data.gov.my/data-catalogue/pricecatcher')")
    conn.execute("INSERT OR REPLACE INTO meta VALUES ('license', 'CC BY 4.0 - data.gov.my / Ministry of Domestic Trade')")
    conn.commit()
    conn.execute("ANALYZE")
    conn.commit()
    conn.close()
    print(f"done -> {DB}", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
