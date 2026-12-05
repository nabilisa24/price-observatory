"""Download PriceCatcher monthly CSVs + lookup tables from data.gov.my.

Usage: python etl/download.py [--from 2025-07] [--to 2026-12]
"""
from __future__ import annotations

import argparse
import datetime as dt
import os
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "data", "raw")
BASE = "https://storage.data.gov.my/pricecatcher/"


def months(start: str, end: str) -> list[str]:
    y, m = map(int, start.split("-"))
    ey, em = map(int, end.split("-"))
    out = []
    while (y, m) <= (ey, em):
        out.append(f"{y}-{m:02d}")
        m += 1
        if m > 12:
            m, y = 1, y + 1
    return out


def fetch(name: str) -> None:
    dest = os.path.join(RAW, name)
    url = BASE + name
    with urllib.request.urlopen(url, timeout=120) as r:
        size = int(r.headers.get("Content-Length") or 0)
        with open(dest, "wb") as f:
            while True:
                chunk = r.read(1 << 20)
                if not chunk:
                    break
                f.write(chunk)
    print(f"  {name} {os.path.getsize(dest)/1e6:.1f} MB", flush=True)


def main() -> int:
    p = argparse.ArgumentParser()
    p.add_argument("--from", dest="start", default="2025-07")
    p.add_argument("--to", dest="end", default=dt.date.today().strftime("%Y-%m"))
    args = p.parse_args()

    os.makedirs(RAW, exist_ok=True)
    for name in ("lookup_item.csv", "lookup_premise.csv"):
        if not os.path.exists(os.path.join(RAW, name)):
            fetch(name)
    for ym in months(args.start, args.end):
        name = f"pricecatcher_{ym}.csv"
        if os.path.exists(os.path.join(RAW, name)):
            print(f"  skip {name}", flush=True)
            continue
        try:
            fetch(name)
        except Exception as exc:  # noqa: BLE001 - keep going for missing months
            print(f"  FAILED {name}: {exc}", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
