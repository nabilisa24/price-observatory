"""Pure analytical helpers (no I/O). Kept separate so they can be unit tested."""
from __future__ import annotations

import math
from statistics import mean, median, pstdev


def pct_change(previous: float, current: float) -> float | None:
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
    ordered = sorted(values)
    n = len(ordered)
    if n == 0:
        return (0.0, 0.0, 0.0)

    def at(p: float) -> float:
        pos = (n - 1) * p
        lo, hi = math.floor(pos), math.ceil(pos)
        if lo == hi:
            return ordered[lo]
        return ordered[lo] + (ordered[hi] - ordered[lo]) * (pos - lo)

    return (at(0.25), at(0.5), at(0.75))


def iqr_flags(values: list[float], k: float = 1.5) -> tuple[float, float, float, float]:
    q1, med, q3 = quantiles(values)
    iqr = q3 - q1
    return (q1 - k * iqr, q1, q3, q3 + k * iqr)


def ols_fit(xs: list[float], ys: list[float]) -> tuple[float, float]:
    n = len(xs)
    if n < 2:
        return (0.0, ys[0] if ys else 0.0)
    mx = sum(xs) / n
    my = sum(ys) / n
    denom = sum((x - mx) ** 2 for x in xs)
    slope = 0.0 if denom == 0 else sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / denom
    return (slope, my - slope * mx)


def mae(actual: list[float], predicted: list[float]) -> float:
    return mean(abs(a - p) for a, p in zip(actual, predicted))


def rmse(actual: list[float], predicted: list[float]) -> float:
    return math.sqrt(mean((a - p) ** 2 for a, p in zip(actual, predicted)))


def mape(actual: list[float], predicted: list[float]) -> float | None:
    pairs = [(a, p) for a, p in zip(actual, predicted) if a != 0]
    if not pairs:
        return None
    return mean(abs((a - p) / a) for a, p in pairs) * 100.0


def describe(values: list[float]) -> dict:
    return {
        "mean": mean(values) if values else None,
        "median": median(values) if values else None,
        "sd": pstdev(values) if len(values) > 1 else 0.0,
        "min": min(values) if values else None,
        "max": max(values) if values else None,
        "n": len(values),
    }
