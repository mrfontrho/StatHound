from __future__ import annotations

import math

import numpy as np
import pandas as pd

from .registry import BY_ID


def ordinal(n: int | float | None) -> str:
    if n is None or (isinstance(n, float) and math.isnan(n)):
        return "—"
    n = int(n)
    if 10 <= n % 100 <= 20:
        suf = "th"
    else:
        suf = {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")
    return f"{n}{suf}"


def signed(v: float, digits: int, suffix: str = "") -> str:
    """'+0.12', '−0.12', or '0.00' when it rounds to zero (never '−0.0'). Unicode minus."""
    r = round(float(v), digits)
    if r == 0:
        return f"{0:.{digits}f}{suffix}"
    return f"{r:+.{digits}f}{suffix}".replace("-", "−")


def fmt(metric_or_unit: str, v) -> str:
    if v is None or (isinstance(v, float) and (math.isnan(v) or math.isinf(v))):
        return "—"
    unit = BY_ID[metric_or_unit].unit if metric_or_unit in BY_ID else metric_or_unit
    if unit == "pct":
        x = v * 100
        return signed(x, 1, "%") if metric_or_unit in ("proe", "croe", "cpoe_pct") else f"{x:.1f}%"
    if unit == "epa":
        return signed(v, 2)
    if unit == "sec":
        return f"{v:.1f}s"
    if unit == "cpoe":
        return signed(v, 1)
    return f"{v:.1f}"


def rank(series: pd.Series, higher_is_better: bool) -> pd.Series:
    """1 = best. Ties share the best rank."""
    return series.rank(ascending=not higher_is_better, method="min")


def clean(obj):
    """Make an object JSON-safe (NaN -> None, numpy -> python)."""
    if isinstance(obj, dict):
        return {str(k): clean(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [clean(v) for v in obj]
    if isinstance(obj, (np.integer,)):
        return int(obj)
    if isinstance(obj, (np.floating, float)):
        f = float(obj)
        return None if math.isnan(f) or math.isinf(f) else round(f, 4)
    if isinstance(obj, (np.bool_,)):
        return bool(obj)
    return obj


def shrink(sum_v: pd.Series, n: pd.Series, prior_mean: float, k: float) -> pd.Series:
    """Empirical-Bayes style shrinkage of a mean toward the league mean."""
    return (sum_v + k * prior_mean) / (n + k)
