"""Data tests run against the built views (build first: python -m stathound.build)."""
from __future__ import annotations

import json
from pathlib import Path

import pytest

DATA = Path(__file__).resolve().parents[2] / "app" / "public" / "data"
BANNED = ["will ", "should", "exploit", "advantage", "lock", "smash", "expect"]


def load(rel):
    return json.loads((DATA / rel).read_text())


@pytest.fixture(scope="session")
def meta():
    if not (DATA / "meta.json").exists():
        pytest.skip("views not built")
    return load("meta.json")


def test_meta(meta):
    assert meta["throughWeek"] >= 1
    assert len(meta["teams"]) == 32
    ids = {m["id"] for m in meta["metrics"]}
    assert {"epa_play", "target_share", "proe"} <= ids
    for m in meta["metrics"]:
        assert m["polarity"] in {"higher", "lower", "role", "style"}


def test_weeks_and_matchups(meta):
    for wk in meta["weeks"]:
        w = load(f"week/{wk}.json")
        assert w["pinned"] in {g["game_id"] for g in w["games"]}
        for g in w["games"]:
            m = load(f"matchup/{g['game_id']}.json")
            assert len(m["sides"]) == 2
            for side in m["sides"]:
                for r in side["rows"]:
                    for k in ("o", "d"):
                        assert 1 <= r[k] <= 32, (g["game_id"], r)
                assert 1 <= len(side["facts"]) <= 2
                for f in side["facts"]:
                    low = f["text"].lower()
                    assert not any(b in low for b in BANNED), f["text"]
                assert len(side["zones"]) == 12
                assert len(side["gaps"]) == 5


def test_lines_are_labeled(meta):
    w = load(f"week/{meta['upcomingWeek']}.json")
    lines = [g["line"] for g in w["games"] if g["line"]]
    for ln in lines:
        assert "−" in ln or ln.startswith("Pick")


def test_players(meta):
    idx = load("search.json")["players"]
    assert len(idx) > 200
    for p in idx[:150]:
        d = load(f"player/{p['id']}.json")
        assert d["pos"] in {"QB", "RB", "WR", "TE"}
        for pc in d["percentiles"]:
            if pc["pct"] is not None:
                assert 0 <= pc["pct"] <= 100
                assert d["qualified"], "only qualified players get percentiles"
        weeks = [w["week"] for w in d["weeks"]]
        assert weeks == sorted(weeks)
        for c in d["change"]:
            assert isinstance(c["notable"], bool)


def test_team_files(meta):
    for t in meta["teams"]:
        d = load(f"team/{t}.json")
        for side in ("offense", "defense"):
            for e in d[side]["eff"]:
                assert 1 <= e["rank"] <= 32
        assert len(d["offense"]["proe"]) == 12
        assert len(d["schedule"]) >= 17


def test_view_sizes(meta):
    """Phone budget: each screen's JSON stays small."""
    for sub, limit in (("matchup", 60_000), ("team", 40_000), ("player", 25_000), ("week", 40_000)):
        for f in (DATA / sub).glob("*.json"):
            assert f.stat().st_size < limit, (f.name, f.stat().st_size)
