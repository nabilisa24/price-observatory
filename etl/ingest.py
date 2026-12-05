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
CREATE TABLE IF NOT EXISTS data_sources (
  source_id    INTEGER PRIMARY KEY,
  source_name  TEXT NOT NULL,
  dataset_name TEXT NOT NULL,
  source_url   TEXT NOT NULL,
  last_updated TEXT,
  attribution  TEXT NOT NULL,
  license      TEXT,
  coverage     TEXT,
  description  TEXT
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
        FROM staging_dedup s
        JOIN premises p ON p.premise_code = s.premise_code
        JOIN items i ON i.item_code = s.item_code AND i.item_code > 0
        WHERE p.state IS NOT NULL AND p.state <> ''
        GROUP BY s.item_code, p.state
        """,
        (month,),
    )
    conn.execute(
        """
        INSERT OR REPLACE INTO obs_monthly_national
        SELECT s.item_code, ?, AVG(s.price), MIN(s.price), MAX(s.price), COUNT(*),
               COUNT(DISTINCT s.premise_code)
        FROM staging_dedup s
        JOIN items i ON i.item_code = s.item_code AND i.item_code > 0
        GROUP BY s.item_code
        """,
        (month,),
    )
    conn.execute(
        """
        INSERT OR REPLACE INTO obs_daily
        SELECT s.item_code, s.date, AVG(s.price), COUNT(*)
        FROM staging_dedup s
        JOIN items i ON i.item_code = s.item_code AND i.item_code > 0
        GROUP BY s.item_code, s.date
        """
    )
    # Raw rows are retained only when the item has an official definition.
    conn.execute(
        "INSERT OR IGNORE INTO obs_recent SELECT date, premise_code, item_code, price "
        "FROM staging_dedup WHERE date >= ? AND item_code IN "
        "(SELECT item_code FROM items WHERE item_code > 0)",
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


def seed_data_sources(conn: sqlite3.Connection) -> None:
    """Record where every byte comes from. Update timestamps are data dates, never invented."""
    meta = dict(conn.execute("SELECT key, value FROM meta").fetchall())
    months = [m for m in meta.get("months", "").split(",") if m]
    latest = conn.execute("SELECT MAX(date) FROM obs_daily").fetchone()[0]
    coverage = f"{months[0]} to {months[-1]}" if months else None
    rows = [
        (
            1,
            "Ministry of Domestic Trade (KPDN)",
            "PriceCatcher: Transactional Records",
            "https://data.gov.my/data-catalogue/pricecatcher",
            latest,
            "Malaysia Open Data (data.gov.my), Ministry of Domestic Trade and "
            "Department of Statistics Malaysia.",
            "CC BY 4.0",
            coverage,
            "Daily premise-level retail price observations collected and verified by "
            "groundstaff for price surveillance.",
        ),
        (
            2,
            "Ministry of Domestic Trade (KPDN)",
            "PriceCatcher Item and Premise Lookup Tables",
            "https://data.gov.my/data-catalogue/lookup_item",
            latest,
            "Malaysia Open Data (data.gov.my), Ministry of Domestic Trade.",
            "CC BY 4.0",
            coverage,
            "Item units, categories, premise names, districts and states used to resolve item "
            "and premise codes.",
        ),
        (
            3,
            "Department of Statistics Malaysia (DOSM)",
            "Malaysia administrative boundaries (state)",
            "https://github.com/dosm-malaysia/data-open",
            None,
            "Department of Statistics Malaysia open geodata repository.",
            "See repository licence",
            "16 states and federal territories",
            "State GeoJSON used only to draw the choropleth; it carries no price data.",
        ),
        (
            4,
            "Department of Statistics Malaysia (DOSM)",
            "Consumer Price Index (reference only)",
            "https://www.dosm.gov.my/",
            None,
            "Department of Statistics Malaysia.",
            "Per DOSM terms of use",
            "Not ingested",
            "Official inflation statistics. Referenced for context only; retail observations "
            "here are not CPI and do not replace it.",
        ),
    ]
    conn.executemany(
        "INSERT OR REPLACE INTO data_sources VALUES (?,?,?,?,?,?,?,?,?)", rows
    )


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
    seed_data_sources(conn)
    conn.commit()
    conn.execute("ANALYZE")
    conn.commit()
    conn.close()
    print(f"done -> {DB}", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
