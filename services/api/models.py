"""Server-side forecasting and anomaly models.

These run only in the analytics layer. The browser receives finished values;
it never trains, fits or scores anything.

Forecasting candidates:
  * seasonal naive (lag 12) and last value — explainable baselines
  * linear trend — NumPy least squares
  * ARIMA — statsmodels
  * random forest — scikit-learn
  * gradient boosting — XGBoost

Every candidate is fitted on a chronological split (the last months are held
out, predicted in order). No shuffle, no future data. Metrics are measured, never
hard-coded. ML candidates are reported for transparency even when the series is
too short for them to be statistically meaningful, but they are marked as not
eligible for selection until at least 24 monthly points exist.
"""
from __future__ import annotations

import warnings

import numpy as np
import pandas as pd

LAGS = (1, 2, 3, 12)
MIN_ML_TRAIN_MONTHS = 24


def _supervised(series: list[float]) -> tuple[np.ndarray, np.ndarray]:
    """Lag design matrix built with pandas; rows with missing lags are dropped."""
    frame = pd.DataFrame({"y": series})
    for lag in LAGS:
        frame[f"lag{lag}"] = frame["y"].shift(lag)
    frame = frame.dropna()
    return frame[[f"lag{lag}" for lag in LAGS]].to_numpy(), frame["y"].to_numpy()


def _recursive_predict(model, history: list[float], steps: int) -> list[float]:
    values = list(history)
    out: list[float] = []
    for _ in range(steps):
        row = np.array([[values[-lag] for lag in LAGS]], dtype=float)
        predicted = float(model.predict(row)[0])
        out.append(predicted)
        values.append(predicted)
    return out


def seasonal_naive(history: list[float], steps: int) -> list[float] | None:
    if len(history) < 12:
        return None
    return [history[len(history) - 12 + i] for i in range(steps)]


def last_value(history: list[float], steps: int) -> list[float]:
    return [history[-1]] * steps


def linear_trend(history: list[float], steps: int) -> list[float]:
    x = np.arange(len(history), dtype=float)
    slope, intercept = np.polyfit(x, np.asarray(history, dtype=float), 1)
    base = len(history)
    return [float(intercept + slope * (base + i)) for i in range(steps)]


def arima(history: list[float], steps: int) -> list[float] | None:
    try:
        from statsmodels.tsa.arima.model import ARIMA

        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            fitted = ARIMA(np.asarray(history, dtype=float), order=(1, 1, 0), trend="n").fit()
            return [float(v) for v in fitted.forecast(steps)]
    except Exception:  # noqa: BLE001 - a failed fit is a skipped candidate, not a request error
        return None


def _tree_features(history: list[float]) -> tuple[np.ndarray, np.ndarray] | None:
    if len(history) <= max(LAGS):
        return None
    x, y = _supervised(history)
    if len(y) < 2:
        return None
    return x, y


def random_forest(history: list[float], steps: int) -> list[float] | None:
    prepared = _tree_features(history)
    if not prepared:
        return None
    try:
        from sklearn.ensemble import RandomForestRegressor

        x, y = prepared
        model = RandomForestRegressor(
            n_estimators=250,
            max_depth=3,
            min_samples_leaf=1,
            random_state=42,
            n_jobs=1,
        ).fit(x, y)
        return _recursive_predict(model, history, steps)
    except Exception:  # noqa: BLE001
        return None


def gradient_boosting(history: list[float], steps: int) -> list[float] | None:
    prepared = _tree_features(history)
    if not prepared:
        return None
    try:
        from xgboost import XGBRegressor

        x, y = prepared
        model = XGBRegressor(
            n_estimators=150,
            max_depth=2,
            learning_rate=0.08,
            subsample=0.9,
            objective="reg:squarederror",
            random_state=42,
            n_jobs=1,
        ).fit(x, y)
        return _recursive_predict(model, history, steps)
    except Exception:  # noqa: BLE001
        return None


CANDIDATES = [
    ("Seasonal naive (lag 12)", "baseline", seasonal_naive),
    ("Last observed value", "baseline", last_value),
    ("Linear trend (OLS)", "trend", linear_trend),
    ("ARIMA (1,1,0)", "statistical", arima),
    ("Random forest", "machine learning", random_forest),
    ("XGBoost", "machine learning", gradient_boosting),
]


def _metrics(actual: list[float], predicted: list[float]) -> dict:
    a = np.asarray(actual, dtype=float)
    p = np.asarray(predicted, dtype=float)
    nonzero = a != 0
    return {
        "mae": float(np.mean(np.abs(a - p))),
        "rmse": float(np.sqrt(np.mean((a - p) ** 2))),
        "mape": float(np.mean(np.abs((a[nonzero] - p[nonzero]) / a[nonzero])) * 100)
        if nonzero.any()
        else None,
    }


def library_versions() -> dict[str, str]:
    versions: dict[str, str] = {"numpy": np.__version__, "pandas": pd.__version__}
    for module, label in (
        ("statsmodels", "statsmodels"),
        ("sklearn", "scikit-learn"),
        ("xgboost", "xgboost"),
    ):
        try:
            versions[label] = __import__(module).__version__
        except Exception:  # noqa: BLE001
            versions[label] = "unavailable"
    return versions


def forecast(history: list[float], horizon: int) -> dict:
    """Chronological backtest of every candidate plus the selected projection."""
    values = [float(v) for v in history]
    n = len(values)
    test_size = min(3, max(1, n // 6))
    train, test = values[:-test_size], values[-test_size:]

    results: list[dict] = []
    skipped: list[dict] = []
    fitted: dict[str, list[float]] = {}

    for name, family, fn in CANDIDATES:
        try:
            predicted = fn(train, len(test))
        except Exception:  # noqa: BLE001
            predicted = None
        if predicted is None:
            skipped.append({"model": name, "reason": "Could not fit on this series."})
            continue
        metrics = _metrics(test, predicted)
        if family == "machine learning":
            eligible = len(train) >= MIN_ML_TRAIN_MONTHS
        elif name.startswith("Seasonal"):
            eligible = len(train) >= 12
        else:
            eligible = True
        results.append(
            {
                "model": name,
                "family": family,
                **metrics,
                "eligible": eligible,
                "note": None
                if eligible
                else (
                    f"Needs at least {MIN_ML_TRAIN_MONTHS} training months; "
                    f"this series has {len(train)}."
                    if family == "machine learning"
                    else "Not enough history for this candidate."
                ),
            }
        )

    usable = [r for r in results if r["eligible"] and r["mape"] is not None]
    best = min(usable or results, key=lambda r: r["mae"])
    fn = next(f for name, _, f in CANDIDATES if name == best["model"])
    predicted = fn(values, horizon)
    if predicted is None:
        raise RuntimeError(f"The selected model {best['model']} could not produce a forecast.")

    return {
        "metrics": results,
        "skipped": skipped,
        "selected_model": best["model"],
        "family": best["family"],
        "predicted": predicted,
        "test_size_months": test_size,
        "train_size_months": len(train),
        "rmse": best["rmse"],
        "interval": best["rmse"] * 1.96,
        "library_versions": library_versions(),
    }


def isolation_flags(prices: list[float]) -> tuple[list[int], list[float]]:
    """Isolation Forest scores for one product/state window (1-D price space)."""
    from sklearn.ensemble import IsolationForest

    values = np.asarray(prices, dtype=float).reshape(-1, 1)
    model = IsolationForest(
        n_estimators=100,
        contamination=0.02,
        random_state=42,
        n_jobs=1,
    )
    labels = model.fit_predict(values)
    scores = -model.score_samples(values)
    return labels.tolist(), scores.tolist()


def warm_models() -> None:
    """Import the ML libraries at startup so the first forecast is not slow."""
    import sklearn.ensemble  # noqa: F401
    import statsmodels.tsa.arima.model  # noqa: F401
    import xgboost  # noqa: F401

