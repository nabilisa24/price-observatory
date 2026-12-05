"""Model and anomaly checks. Run: python services/api/test_models.py"""
from __future__ import annotations

import math
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from models import forecast, isolation_flags  # noqa: E402


class TestModels(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # 36 monthly points with trend + seasonality, enough to make ML eligible.
        cls.series = [
            round(10 + 0.04 * i + 0.6 * math.sin(i / 2), 3) for i in range(36)
        ]
        cls.result = forecast(cls.series, 6)

    def test_chronological_split(self):
        self.assertEqual(self.result["test_size_months"], 3)
        self.assertEqual(self.result["train_size_months"], 33)

    def test_all_candidates_evaluated(self):
        names = {m["model"] for m in self.result["metrics"]}
        for required in (
            "Seasonal naive (lag 12)",
            "Last observed value",
            "Linear trend (OLS)",
            "ARIMA (1,1,0)",
            "Random forest",
            "XGBoost",
        ):
            self.assertIn(required, names)

    def test_ml_eligible_with_long_history(self):
        ml = [m for m in self.result["metrics"] if "forest" in m["model"].lower() or m["model"] == "XGBoost"]
        self.assertTrue(ml)
        self.assertTrue(all(m["eligible"] for m in ml))

    def test_metrics_are_measured(self):
        for m in self.result["metrics"]:
            self.assertGreaterEqual(m["mae"], 0)
            self.assertGreaterEqual(m["rmse"], m["mae"] - 1e-9)
            self.assertIsNotNone(m["mape"])

    def test_selection_and_horizon(self):
        names = {m["model"] for m in self.result["metrics"]}
        self.assertIn(self.result["selected_model"], names)
        self.assertEqual(len(self.result["predicted"]), 6)
        self.assertTrue(all(isinstance(v, float) for v in self.result["predicted"]))
        self.assertIn("statsmodels", self.result["library_versions"])

    def test_short_series_gates_ml(self):
        short = forecast(self.series[:17], 3)
        ml = [m for m in short["metrics"] if m["family"] == "machine learning"]
        self.assertTrue(ml)
        self.assertTrue(all(not m["eligible"] for m in ml))
        self.assertFalse(
            any(m["model"] == short["selected_model"] for m in ml),
            "an ineligible ML model must not be selected",
        )

    def test_isolation_forest_scores(self):
        prices = [8.0, 8.1, 7.9, 8.2, 8.0, 7.8, 8.3, 20.0, 8.1, 8.0] * 5
        labels, scores = isolation_flags(prices)
        self.assertEqual(len(labels), len(prices))
        self.assertEqual(len(scores), len(prices))
        self.assertTrue(all(math.isfinite(s) for s in scores))
        self.assertEqual(scores.index(max(scores)) % 10, 7, "the 20.0 price should score highest")


if __name__ == "__main__":
    unittest.main()
