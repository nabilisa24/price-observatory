"""Apply additive schema changes, refresh attribution and enforce item integrity.

Safe to run repeatedly. It never deletes source CSVs; it removes derived
observations whose item code is absent from the official lookup, because a
product without a name and unit cannot be aggregated responsibly.

Run: python etl/migrate.py
"""
from __future__ import annotations

import sqlite3
import sys

from ingest import DB, SCHEMA, seed_data_sources

KNOWN = "SELECT item_code FROM items WHERE item_code > 0"


def main() -> int:
    conn = sqlite3.connect(DB)
    conn.executescript(SCHEMA)

    excluded_obs = conn.execute(
        f"SELECT COALESCE(SUM(n_obs), 0) FROM obs_monthly_national WHERE item_code NOT IN ({KNOWN})"
    ).fetchone()[0]
    excluded_raw = conn.execute(
        f"SELECT COUNT(*) FROM obs_recent WHERE item_code NOT IN ({KNOWN})"
    ).fetchone()[0]
    for table in ("obs_monthly", "obs_monthly_national", "obs_daily", "obs_recent"):
        conn.execute(f"DELETE FROM {table} WHERE item_code NOT IN ({KNOWN})")

    seed_data_sources(conn)
    conn.execute(
        "INSERT OR REPLACE INTO meta VALUES ('excluded_unknown_item_observations', ?)",
        (str(excluded_obs),),
    )
    conn.commit()

    sources = conn.execute("SELECT COUNT(*) FROM data_sources").fetchone()[0]
    total = conn.execute("SELECT COALESCE(SUM(n_obs),0) FROM obs_monthly_national").fetchone()[0]
    conn.close()
    print(
        f"schema current; {sources} sources · {total:,} observations retained · "
        f"{excluded_obs:,} excluded (undefined items) · {excluded_raw:,} raw rows removed"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
