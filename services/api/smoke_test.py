"""End-to-end API smoke test against a running server (port 8000).

Run: python services/api/smoke_test.py
Exits non-zero on the first failed assertion.
"""
from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request

BASE = os.environ.get("PRICE_API_BASE", "http://127.0.0.1:8000") + "/api"


def get(path: str):
    with urllib.request.urlopen(BASE + path, timeout=120) as r:
        return json.load(r)


def post(path: str, body: dict):
    req = urllib.request.Request(
        BASE + path,
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.load(r)


def check(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)


def main() -> int:
    status = get("/data/status")
    check(status["products"] > 0, "no products in status")
    check(len(status["months"]) > 0, "no months ingested")
    check(status["latest_complete_month"] <= status["months"][-1], "invalid complete month")
    print("status ok:", status["observations"], "observations")

    overview = get("/overview")
    headline = overview["headline"]
    check(headline is not None, "overview has no headline")
    check(len(headline["series"]) >= 2, "headline series too short")
    check(
        headline["series"][-1]["month"] == overview["period"]["latest_complete_month"],
        "headline series includes an incomplete month",
    )
    check(len(overview["latest_observations"]) > 0, "no latest observations")
    check(len(overview["index"]) > 2, "price index missing")
    print("overview ok:", headline["item"], round(headline["change_pct"], 1), "%")

    products = get("/products?page_size=5")
    check(0 < len(products["items"]) <= 5, "product page size wrong")
    check(products["total"] >= len(products["items"]), "product total wrong")
    check(
        all(item["latest_price"] is not None for item in products["items"]),
        "products without observations leaked into the default list",
    )
    print("products ok:", products["total"], "with observations")

    options = get("/products/options")["items"]
    check(len(options) > 0, "no product options")
    covered = [o for o in options if o["months"] >= 14]
    check(len(covered) > 0, "no product has enough history")
    item = covered[0]["item_code"]

    detail = get(f"/products/{item}")
    check(len(detail["series"]) >= 14, "product detail series too short")
    check(detail["month"] == detail["series"][-1]["month"], "detail month mismatch")
    print("product detail ok:", detail["item"]["item"])

    trends = get(f"/prices/trends?item={item}&months=12&granularity=monthly")
    check(len(trends["points"]) == 12, "trend window wrong")
    check(trends["points"][-1]["period"] == detail["month"], "trend ends before latest month")

    locations = get(f"/locations/compare?item={item}")
    check(len(locations["states"]) > 0, "no state comparison")
    check(locations["national"] is not None, "no national reference")
    print("locations ok:", len(locations["states"]), "states")

    forecast = get(f"/forecast?item={item}&horizon=6")
    check(forecast["available"], "forecast unavailable for a well-covered item")
    check(len(forecast["forecast"]) == 6, "forecast horizon wrong")
    check(len(forecast["backtest"]["metrics"]) >= 5, "model evaluation is incomplete")
    names = {m["model"] for m in forecast["backtest"]["metrics"]}
    for required in ("Seasonal naive (lag 12)", "ARIMA (1,1,0)", "Random forest", "XGBoost"):
        check(required in names, f"missing forecast candidate: {required}")
    check(forecast["model"] in names, "selected model is not in the evaluation table")
    check(bool(forecast["library_versions"]), "model library versions missing")
    check(
        any(not m["eligible"] for m in forecast["backtest"]["metrics"]),
        "short series should mark ML candidates as limited history",
    )
    print("forecast ok:", forecast["model"], "|", ", ".join(sorted(names)))

    anomalies = get("/anomalies?method=iqr&window=30")
    check(anomalies["available"], "anomaly endpoint unavailable")
    check(anomalies["observations_considered"] > 0, "no observations considered")
    print("anomalies ok:", anomalies["flagged_total"], "flagged")

    iforest = get("/anomalies?method=isolation_forest&window=30")
    check(iforest["available"], "isolation forest endpoint unavailable")
    check(iforest["method"] == "isolation_forest", "isolation forest method not applied")
    print("isolation forest ok:", iforest["flagged_total"], "flagged")

    sources = get("/data/sources")["sources"]
    check(len(sources) >= 2, "source attribution is incomplete")
    pricecatcher = next((s for s in sources if "PriceCatcher" in s["dataset_name"]), None)
    check(pricecatcher is not None, "PriceCatcher source missing")
    check("CC BY 4.0" in (pricecatcher.get("license") or ""), "PriceCatcher licence missing")
    check(bool(pricecatcher.get("source_url")), "PriceCatcher URL missing")
    print("sources ok:", len(sources), "records")

    basket = post(
        "/basket/compare",
        {"items": [{"item_code": 1, "quantity": 1}, {"item_code": 2, "quantity": 2}]},
    )
    check(len(basket["results"]) > 0, "basket returned no locations")
    check(
        all(
            not r["lines"] or abs(r["total"] - sum(line["line_total"] for line in r["lines"])) < 1e-6
            for r in basket["results"]
        ),
        "basket totals do not equal the sum of their lines",
    )
    print("basket ok:", len(basket["results"]), "states")

    # Error handling must keep one shape: {"error": {"code", "message"}}
    try:
        get("/products?page_size=1")
        raise AssertionError("invalid page_size was accepted")
    except urllib.error.HTTPError as exc:
        body = json.load(exc)
        check("error" in body and "message" in body["error"], f"inconsistent error body: {body}")
    print("validation error shape ok")

    print("ALL CHECKS PASSED")
    return 0


if __name__ == "__main__":
    sys.exit(main())
