"""Cross-checks of the metric code against raw play-by-play (builds from the cache)."""
from __future__ import annotations

from pathlib import Path

import pandas as pd
import pytest

from stathound import players as P
from stathound import team_metrics as T

CACHE = Path(__file__).resolve().parents[1] / ".raw"


@pytest.fixture(scope="module")
def frames():
    f = CACHE / "play_by_play_2026.parquet"
    if not f.exists():
        pytest.skip("no cached pbp")
    pbp = pd.read_parquet(f)
    d = T.prepare(pbp)
    roster = pd.read_parquet(CACHE / "roster_2026.parquet")
    g, pl = P.player_frames(d["plays"], roster, None)
    return d, g, pl


def test_targets_sum_to_team_targets(frames):
    _, g, _ = frames
    tg = g.groupby(["game_id", "posteam"]).agg(t=("targets", "sum"), team=("team_targets", "max"))
    # Non-skill receivers (e.g. OL tackle-eligible) can be targeted, so player sum <= team total.
    assert (tg["t"] <= tg["team"] + 1e-9).all()
    assert (tg["t"] / tg["team"]).mean() > 0.97


def test_garbage_filter_bounds(frames):
    d, _, _ = frames
    assert d["eff"]["wp"].between(0.10, 0.90).all()


def test_ranks_cover_32(frames):
    d, _, _ = frames
    off = T.unit_table(d["eff"], d["drives"], "off")
    de = T.unit_table(d["eff"], d["drives"], "def")
    ro, rd = T.rank_units(off, de)
    assert len(ro) == 32 and ro["epa_play"].min() == 1 and rd["epa_play"].max() <= 32


def test_ratio_of_sums(frames):
    _, g, _ = frames
    pid = g.groupby("pid")["targets"].sum().idxmax()
    d = g[g["pid"] == pid]
    r = P.ratios(d)
    assert abs(r["target_share"] - d["targets"].sum() / d["team_targets"].sum()) < 1e-9
