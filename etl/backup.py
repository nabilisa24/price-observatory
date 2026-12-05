"""Create an integrity-checked SQLite backup before deployment or re-ingestion.

Usage: python etl/backup.py [output-directory]
"""
from __future__ import annotations

import datetime as dt
import os
import sqlite3
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB = os.environ.get("PRICE_DB_PATH", os.path.join(ROOT, "data", "price_observatory.db"))


def main() -> int:
    out_dir = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "data", "backups")
    os.makedirs(out_dir, exist_ok=True)
    stamp = dt.datetime.now().strftime("%Y%m%d-%H%M%S")
    out = os.path.join(out_dir, f"price_observatory-{stamp}.db")

    src = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)
    safe = out.replace("'", "''")
    src.execute(f"VACUUM INTO '{safe}'")
    src.close()

    check = sqlite3.connect(out)
    integrity = check.execute("PRAGMA integrity_check").fetchone()[0]
    observations = check.execute("SELECT SUM(n_obs) FROM obs_monthly_national").fetchone()[0]
    check.close()

    size_mb = os.path.getsize(out) / 1e6
    print(f"backup: {out} ({size_mb:.1f} MB)")
    print(f"integrity_check: {integrity}")
    print(f"observations: {observations:,}")
    return 0 if integrity == "ok" else 1


if __name__ == "__main__":
    sys.exit(main())
