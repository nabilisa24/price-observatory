"""Pure analytical helpers (no I/O). NumPy is the calculation layer."""
from __future__ import annotations

import math

import numpy as np


def pct_change(previous: float | None, current: float | None) -> float | None:
    if previous is None or current is None or previous == 0:
        return None
    return (current - previous) / previous * 100.0


def month_add(month: str, delta: int) -> str:
    y, m = map(int, month.split("-"))
    total = y * 12 + (m - 1) + delta
    return f"{total // 12:04d}-{total % 12 + 1:02d}"


def month_label(month: str) -> str:
    import datetime as dt

    parsed = dt.datetime.strptime(month, "%Y-%m")
    return parsed.strftime("%b %Y")


def quantiles(values: list[float]) -> tuple[float, float, float]:
    """Linear-interpolated quartiles (Q1, median, Q3)."""
    if not values:
        return (0.0, 0.0, 0.0)
    q1, median, q3 = np.quantile(np.asarray(values, dtype=float), [0.25, 0.5, 0.75])
    return (float(q1), float(median), float(q3))


def iqr_flags(values: list[float], k: float = 1.5) -> tuple[float, float, float, float]:
    q1, med, q3 = quantiles(values)
    iqr = q3 - q1
    return (q1 - k * iqr, q1, q3, q3 + k * iqr)


def ols_fit(xs: list[float], ys: list[float]) -> tuple[float, float]:
    if len(xs) < 2:
        return (0.0, ys[0] if ys else 0.0)
    slope, intercept = np.polyfit(
        np.asarray(xs, dtype=float), np.asarray(ys, dtype=float), 1
    )
    return (float(slope), float(intercept))


def mae(actual: list[float], predicted: list[float]) -> float:
    a = np.asarray(actual, dtype=float)
    p = np.asarray(predicted, dtype=float)
    return float(np.mean(np.abs(a - p)))


def rmse(actual: list[float], predicted: list[float]) -> float:
    a = np.asarray(actual, dtype=float)
    p = np.asarray(predicted, dtype=float)
    return float(np.sqrt(np.mean((a - p) ** 2)))


def mape(actual: list[float], predicted: list[float]) -> float | None:
    a = np.asarray(actual, dtype=float)
    p = np.asarray(predicted, dtype=float)
    mask = a != 0
    if not mask.any():
        return None
    return float(np.mean(np.abs((a[mask] - p[mask]) / a[mask])) * 100.0)


def describe(values: list[float]) -> dict:
    if not values:
        return {"mean": None, "median": None, "sd": 0.0, "min": None, "max": None, "n": 0}
    arr = np.asarray(values, dtype=float)
    return {
        "mean": float(arr.mean()),
        "median": float(np.median(arr)),
        "sd": float(arr.std()),
        "min": float(arr.min()),
        "max": float(arr.max()),
        "n": int(arr.size),
    }
