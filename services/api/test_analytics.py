"""Unit checks for the analytical helpers. Run: python services/api/test_analytics.py"""
from __future__ import annotations

import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from analytics import (  # noqa: E402
    describe,
    iqr_flags,
    mae,
    mape,
    month_add,
    ols_fit,
    pct_change,
    quantiles,
    rmse,
)


class TestAnalytics(unittest.TestCase):
    def test_pct_change(self):
        self.assertAlmostEqual(pct_change(2.0, 3.0), 50.0)
        self.assertAlmostEqual(pct_change(4.0, 3.0), -25.0)
        self.assertIsNone(pct_change(0, 3.0))
        self.assertIsNone(pct_change(None, 3.0))

    def test_month_add_wraps_years(self):
        self.assertEqual(month_add("2026-01", -1), "2025-12")
        self.assertEqual(month_add("2026-11", 2), "2027-01")
        self.assertEqual(month_add("2025-07", -12), "2024-07")

    def test_quantiles(self):
        q1, median, q3 = quantiles([1, 2, 3, 4, 5])
        self.assertEqual(median, 3)
        self.assertAlmostEqual(q1, 2)
        self.assertAlmostEqual(q3, 4)

    def test_iqr_bounds(self):
        lower, q1, q3, upper = iqr_flags([1, 2, 3, 4, 5], k=1.5)
        self.assertAlmostEqual(lower, 2 - 1.5 * 2)
        self.assertAlmostEqual(upper, 4 + 1.5 * 2)

    def test_regression_slope(self):
        slope, intercept = ols_fit([0, 1, 2, 3], [1, 3, 5, 7])
        self.assertAlmostEqual(slope, 2)
        self.assertAlmostEqual(intercept, 1)

    def test_errors(self):
        self.assertAlmostEqual(mae([1, 2], [2, 2]), 0.5)
        self.assertAlmostEqual(rmse([0, 0], [3, 4]), (12.5) ** 0.5)
        self.assertAlmostEqual(mape([100, 50], [110, 45]), 10.0)
        self.assertIsNone(mape([0], [1]))

    def test_describe(self):
        stats = describe([1, 2, 3])
        self.assertEqual(stats["mean"], 2)
        self.assertEqual(stats["median"], 2)
        self.assertEqual(stats["n"], 3)
        self.assertAlmostEqual(stats["sd"], 0.8165, places=3)


if __name__ == "__main__":
    unittest.main()
