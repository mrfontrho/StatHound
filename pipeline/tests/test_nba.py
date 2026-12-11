"""NBA view tests. Run after `python -m stathound.nba.build`."""
from __future__ import annotations

import glob
import json
from pathlib import Path

import pandas as pd
import pytest

DATA = Path(__file__).resolve().parents[2] / "app" / "public" / "data" / "nba"
RAW = Path(__file__).resolve().parents[1] / ".raw" / "nba"
BANNED = ["will ", "should", "exploit", "advantage", "lock", "smash", "expect"]

pytestmark = pytest.mark.skipif(not (DATA / "meta.json").exists(), reason="NBA views not built")


def j(rel):
    return json.loads((DATA / rel).read_text())


def test_meta():
    m = j("meta.json")
    assert m["nTeams"] == 30 and len(m["teams"]) == 30
    assert m["games"] > 0 and m["through"]


def test_days_and_games():
    m = j("meta.json")
    for day in m["days"]:
        d = j(f"day/{day}.json")
        teams = [p["team"] for p in d["featured"]]
        assert len(teams) == len(set(teams))
        mm = [next(g for g in d["games"] if g["game_id"] == s["game_id"])["mismatch"] for s in d["spotlight"] if s["kind"] == "mismatch"]
        assert mm == sorted(mm, reverse=True)
        for g in d["games"]:
            gm = j(f"game/{g['game_id']}.json")
            for s in gm["sides"]:
                assert 1 <= len(s["facts"]) <= 2
                for f in s["facts"]:
                    assert not any(b in f["text"].lower() for b in BANNED), f["text"]
                assert len(s["zones"]) == 5
                assert abs(sum(z["share"] for z in s["zones"]) - 1) < 0.02
                for r in s["rows"]:
                    assert 1 <= r["o"] <= 30 and 1 <= r["d"] <= 30


def test_players():
    files = glob.glob(str(DATA / "player/*.json"))
    assert len(files) > 300
    for f in files[:150]:
        p = json.loads(open(f).read())
        if not p["qualified"]:
            assert all(r["pct"] is None for r in p["percentiles"])
        weeks = [w["week"] for w in p["weeks"]]
        assert weeks == sorted(weeks) and len(weeks) == len(set(weeks))
        assert abs(sum(z["share"] for z in p["zones"]) - 1) < 0.02 or sum(z["n"] for z in p["zones"]) == 0


def test_tables_and_teams():
    t = j("teams.json")
    assert len(t["rows"]) == 30
    assert abs(sum(r["net"] for r in t["rows"])) < 15  # nets roughly cancel
    for pos in ("G", "F", "C"):
        assert j(f"players/{pos}.json")["rows"]


def test_size_budgets():
    for pat, kb in (("game/*.json", 40), ("team/*.json", 30), ("player/*.json", 25), ("day/*.json", 40)):
        for f in glob.glob(str(DATA / pat)):
            assert Path(f).stat().st_size < kb * 1024, f


@pytest.mark.skipif(not RAW.exists(), reason="raw NBA cache not present")
def test_pbp_points_match_box():
    from stathound.nba import metrics as M
    pbp = pd.read_parquet(next(RAW.glob("pbp_*.parquet")))
    tb = pd.read_parquet(next(RAW.glob("team_box_*.parquet")))
    p = pbp[(pbp["scoring_play"] == True) & (pbp["season_type"] == 2)]  # noqa: E712
    sc = p.groupby(["game_id", "team_id"])["score_value"].sum()
    box = tb.set_index(["game_id", "team_id"])["team_score"].astype(float)
    box.index = box.index.set_levels([box.index.levels[0], box.index.levels[1].astype(float)])
    jn = pd.concat([sc.rename("pbp"), box.rename("box")], axis=1).dropna()
    assert (jn["pbp"] == jn["box"]).mean() > 0.99
    d = M.prepare(pbp)
    assert 0.02 < d["poss"]["garbage"].mean() < 0.15
