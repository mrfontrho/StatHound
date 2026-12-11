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
        gids = [p["game_id"] for p in d["featured"]]
        assert len(gids) == len(set(gids))  # at most one featured player per game
        assert all(p["gap"] >= 2 and p["pct"] >= 60 and p["usg"] >= 0.20 for p in d["featured"])
        kinds = [s["kind"] for s in d["spotlight"]]
        assert "clash" not in kinds[1:]  # the clash game leads when present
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
        for r in p["percentiles"]:
            if r["id"] == "fg3" and p["attempts"]["fg3"] < 75:
                assert r["pct"] is None
        weeks = [w["week"] for w in p["weeks"]]
        assert weeks == sorted(weeks) and len(weeks) == len(set(weeks))
        assert abs(sum(z["share"] for z in p["zones"]) - 1) < 0.02 or sum(z["n"] for z in p["zones"]) == 0


def test_tables_and_teams():
    t = j("teams.json")
    assert len(t["rows"]) == 30
    assert abs(sum(r["net"] for r in t["rows"])) < 15  # nets roughly cancel
    for pos in ("G", "F", "C"):
        assert j(f"players/{pos}.json")["rows"]


def test_player_box_scores():
    """The Stat lines card (singles and combos like PRA) reads the per-game box: every game, oldest first, matching the games count."""
    for f in glob.glob(str(DATA / "player/*.json"))[:40]:
        p = json.loads(Path(f).read_text())
        box = p["box"]
        assert len(box) == p["games"], f
        assert [b[0] for b in box] == sorted(b[0] for b in box)
        assert all(len(b) == 19 and min(b[3:18]) >= 0 and b[18] >= -1 for b in box)
        assert all(b[7] <= b[8] and b[9] <= b[10] and b[11] <= b[12] for b in box)  # makes never exceed attempts


def test_player_quarters_and_shots():
    """Quarter lines add up to the box score and shots sit on the court, one file per player.
    Quarter minutes come from substitution events; a few games have subs missing from ESPN's
    play-by-play (about 0.2% of player-games), so minutes are checked as a rate, not per game."""
    checked = games = close = 0
    for f in sorted(glob.glob(str(DATA / "player/*.json"))):
        p = json.loads(Path(f).read_text())
        more = json.loads((DATA / "player" / "more" / Path(f).name).read_text())
        assert len(more["q"]) == len(p["box"])
        for b, q in zip(p["box"], more["q"]):
            if q is None:
                continue
            tot = [sum(x) for x in zip(*q)]
            assert len(q) >= 4
            games += 1
            close += abs(tot[0] - b[3]) <= 3  # minutes from substitutions
            checked += tot[1] == b[4]  # points
        assert all(0 <= s[0] < len(p["box"]) and 0 <= s[1] <= 50 and -5 <= s[2] <= 47 for s in more["shots"])
    assert checked > 0
    assert close / games >= 0.99, (close, games)


def test_size_budgets():
    for pat, kb in (("game/*.json", 40), ("team/*.json", 30), ("player/*.json", 25), ("player/more/*.json", 60), ("day/*.json", 40)):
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


@pytest.mark.skipif(not RAW.exists(), reason="raw NBA cache not present")
def test_team_points_and_possessions_match_box():
    """With garbage time switched off, play-by-play team points equal box points, and play-by-play
    possessions sit within ~4% of the box-score estimate (FGA − ORB + TOV + 0.44 FTA)."""
    from stathound.nba import metrics as M
    pbp = pd.read_parquet(next(RAW.glob("pbp_*.parquet")))
    tb = pd.read_parquet(next(RAW.glob("team_box_*.parquet")))
    d = M.prepare(pbp)
    for k in ("ev", "poss", "shots"):
        d[k] = d[k].assign(garbage=False)
    b = M.team_box(d).set_index(["game_id", "team"])
    t = tb[tb["season_type"] == 2].copy()
    t["team"] = t["team_id"].astype(int)
    t = t.set_index(["game_id", "team"])
    jn = b.join(t[["team_score", "field_goals_attempted", "offensive_rebounds", "total_turnovers", "free_throws_attempted"]], how="inner")
    assert len(jn) > 100
    assert (jn["pts"] == jn["team_score"].astype(float)).mean() > 0.99
    # missed end-of-period heaves are left out, as in the official box
    assert (jn["fga"] == jn["field_goals_attempted"].astype(float)).mean() > 0.95
    est = jn["field_goals_attempted"] - jn["offensive_rebounds"] + jn["total_turnovers"] + 0.44 * jn["free_throws_attempted"]
    ratio = jn["poss"].sum() / est.sum()
    assert 0.96 < ratio < 1.04, ratio


def test_quarters_sum_to_official_box():
    """Halves and quarters come from play-by-play; their sums must match the official box score almost always.
    The remaining gap is post-game stat corrections (a rebound or assist re-credited to a teammate), which the
    play-by-play never sees, so it can't be placed in a quarter."""
    idx = json.loads((DATA / "search.json").read_text())["players"]
    tot = ok = 0
    for p in idx[:150]:
        d = json.loads((DATA / f"player/{p['id']}.json").read_text())
        m = json.loads((DATA / f"player/more/{p['id']}.json").read_text())
        for b, q in zip(d["box"], m["q"]):
            if q is None:
                continue
            tot += 1
            ok += all(sum(r[j] for r in q) == b[i] for i, j in ((4, 1), (5, 2), (6, 3), (7, 4), (8, 5), (10, 7)))
    assert tot > 500 and ok / tot >= 0.97, (ok, tot)
