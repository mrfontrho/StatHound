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
                assert len(side["zones"]) == 10  # 3 depths x 3 directions + one pooled 20+ cell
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
    for sub, limit in (("matchup", 60_000), ("team", 40_000), ("player", 25_000), ("player/more", 40_000), ("week", 40_000)):
        for f in (DATA / sub).glob("*.json"):
            assert f.stat().st_size < limit, (f.name, f.stat().st_size)


def test_week_v2_fields():
    meta = json.loads((DATA / "meta.json").read_text())
    w = json.loads((DATA / f"week/{meta['upcomingWeek']}.json").read_text())
    assert 1 <= len(w["spotlight"]) <= 4
    teams = [p["team"] for p in w["featured"]]
    assert len(teams) == len(set(teams)), "featured players must be one per team"
    for p in w["featured"]:
        assert p["pct"] >= 60 and p["oppRank"] >= 22
    for g in w["games"]:
        assert len(g["edges"]) == 2
        for e in g["edges"]:
            assert 1 <= e["o"] <= 32 and 1 <= e["d"] <= 32
    # spotlight is ordered by EPA edge
    by = {g["game_id"]: g for g in w["games"]}
    mm = [by[s["game_id"]]["mismatch"] for s in w["spotlight"] if s["kind"] == "mismatch"]
    assert mm == sorted(mm, reverse=True)


def test_tables():
    t = json.loads((DATA / "teams.json").read_text())
    assert len(t["rows"]) == 32
    for pos in ("QB", "RB", "WR", "TE"):
        p = json.loads((DATA / f"players/{pos}.json").read_text())
        assert p["rows"] and len(p["cols"]) == 3


def test_no_negative_zero():
    import glob
    for f in glob.glob(str(DATA / "player/*.json"))[:100]:
        assert "−0.0\"" not in open(f).read() and "−0.00\"" not in open(f).read()


def test_upcoming_week_has_unplayed_games(meta):
    """A Thursday game must not mark its week finished: the upcoming week still holds unplayed games."""
    wk = meta["upcomingWeek"]
    if wk is None:
        pytest.skip("season over")
    week = json.loads((DATA / "week" / f"{wk}.json").read_text())
    assert any(not g["final"] for g in week["games"])
    assert min(meta["weeks"]) == wk


def test_deep_zone_pooled(meta):
    wk = meta["upcomingWeek"] or max(meta["weeks"])
    week = json.loads((DATA / "week" / f"{wk}.json").read_text())
    mm = json.loads((DATA / "matchup" / f"{week['games'][0]['game_id']}.json").read_text())
    deep = [z for z in mm["sides"][0]["zones"] if z["depth"] == "deep"]
    assert len(deep) == 1 and deep[0]["dir"] == "all"


def test_player_box_quarters_and_plays():
    """Per-game box rows, quarter rows that sum to them, and play-map entries in range."""
    idx = json.loads((DATA / "search.json").read_text())["players"]
    for p in idx[:120]:
        d = json.loads((DATA / f"player/{p['id']}.json").read_text())
        m = json.loads((DATA / f"player/more/{p['id']}.json").read_text())
        assert len(m["q"]) == len(d["box"])
        wk = [b[0] for b in d["box"]]
        assert wk == sorted(wk)
        for b, q in zip(d["box"], m["q"]):
            assert len(b) == 31
            assert b[6] <= b[5] and b[18] <= b[17]  # completions <= attempts, catches <= targets
            if q is not None:
                assert 4 <= len(q) <= 5
                for i in range(5, 31):  # every play-by-play column; snaps (3, 4) exist only per game
                    tol = 0.03 if i in (12, 16, 22, 27) else 0.51
                    assert abs(sum(r[i - 3] for r in q) - b[i]) <= tol, (p["id"], i)
        for x in m["plays"]:
            gi, kind, lane, yds = x[:4]
            assert 0 <= gi < len(d["box"]) and kind in (0, 1) and -10 <= yds <= 50
            assert 0 <= lane <= (2 if kind == 0 else 6)


def test_qb_scrambles_count_as_carries():
    """nflverse codes scrambles as pass plays (rush = 0, qb_scramble = 1); a QB's rushing line must include them."""
    idx = json.loads((DATA / "search.json").read_text())["players"]
    qbs = [p for p in idx if p["pos"] == "QB"][:12]
    scr = runs = 0
    for p in qbs:
        m = json.loads((DATA / f"player/more/{p['id']}.json").read_text())
        assert all(len(x) == 9 for x in m["plays"])
        runs += sum(1 for x in m["plays"] if x[1] == 1)
        scr += sum(x[8] for x in m["plays"] if x[1] == 1)
    assert scr / runs > 0.25, "scrambles are a large share of starting QBs' carries"
    for p in [p for p in idx if p["pos"] in ("WR", "TE")][:20]:
        m = json.loads((DATA / f"player/more/{p['id']}.json").read_text())
        assert not any(x[8] for x in m["plays"]), "only QBs scramble"


def test_counts_match_official_player_stats():
    """Box counts are graded like sportsbooks grade: they must match nflverse's official weekly player stats."""
    import pandas as pd
    import pytest
    src = Path(__file__).resolve().parents[1] / ".raw" / f"stats_player_week_{json.loads((DATA / 'meta.json').read_text())['season']}.parquet"
    if not src.exists():
        pytest.skip("official player stats not downloaded")
    ps = pd.read_parquet(src)
    ps = ps[ps["season_type"] == "REG"].drop_duplicates(["player_id", "week"]).set_index(["player_id", "week"])
    cols = {5: "attempts", 6: "completions", 7: "passing_yards", 8: "passing_tds", 9: "passing_interceptions", 13: "carries",
            14: "rushing_yards", 15: "rushing_tds", 17: "targets", 18: "receptions", 19: "receiving_yards", 20: "receiving_tds"}
    tot = ok = 0
    for f in (DATA / "player").glob("*.json"):
        d = json.loads(f.read_text())
        for b in d["box"]:
            k = (d["id"], int(b[0]))
            if k not in ps.index:  # snap-count-only games (blockers): nothing to grade
                assert not any(b[i] for i in cols), k
                continue
            r = ps.loc[k]
            tot += 1
            ok += all(int(b[i]) == int(r[c] or 0) for i, c in cols.items())
    # known gaps: lateral yards and a few plays nflverse has no EPA for
    assert ok / tot >= 0.99, (ok, tot)
