"""NFL per-quarter player lines and play locations, from the same plays (and filters) as players.player_frames.

Box/quarter column layout (index in the per-game row; 0-2 are week, opponent, home):
    3 snaps, 4 team snaps, 5 att, 6 comp, 7 pass yds, 8 pass TD, 9 INT, 10 sacks, 11 dropbacks, 12 EPA on dropbacks,
    13 carries, 14 rush yds, 15 rush TD, 16 EPA on carries, 17 targets, 18 rec, 19 rec yds, 20 rec TD,
    21 air yds on targets, 22 EPA on targets, 23 team targets, 24 team carries, 25 team air yds,
    26 air yds thrown (QB), 27 CPOE sum, 28 CPOE count, 29 kneel-downs, 30 spikes
Counts follow official scoring, as sportsbooks grade: kneel-downs are carries (with their yards) and spikes are
incomplete attempts. EPA columns leave both out, so EPA per carry uses carries minus kneel-downs and aDOT uses
attempts minus spikes.
Snaps exist only per game, so quarter rows carry 0 there. Overtime is quarter 5.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

QCOLS = ["snaps", "team_snaps", "att", "comp", "pass_yds", "pass_td", "ints", "sacks", "dropbacks", "epa_db",
         "carries", "rush_yds", "rush_td", "epa_r", "targets", "rec", "rec_yds", "rec_td", "air", "epa_t",
         "team_targets", "team_carries", "team_air", "air_q", "cpoe_sum", "cpoe_n", "kneels", "spikes"]
FIRST = 3  # QCOLS[0] sits at index 3 of a box row
LANES = {("left", "end"): 0, ("left", "tackle"): 1, ("left", "guard"): 2, ("middle", None): 3,
         ("right", "guard"): 4, ("right", "tackle"): 5, ("right", "end"): 6}
PASS_LANE = {"left": 0, "middle": 1, "right": 2}


def _frames(plays: pd.DataFrame):
    p = plays.copy()
    assert p["qtr"].notna().all(), "plays with no quarter"
    p["qtr"] = p["qtr"].astype(int).clip(upper=5)
    tg = p[(p["pass_attempt"] == 1) & p["receiver_player_id"].notna() & (p["sack"].fillna(0) == 0)]
    car = p[((p["rush"] == 1) | (p["qb_scramble"].fillna(0) == 1)) & p["rusher_player_id"].notna()]
    db = p[p["is_db"]].copy()
    db["qb_id"] = db["passer_player_id"].fillna(db["rusher_player_id"])
    db = db[db["qb_id"].notna()]
    att = db[(db["pass_attempt"] == 1) & (db["sack"].fillna(0) == 0)]
    return p, tg, car, db, att


def quarter_lines(plays: pd.DataFrame, player_games: pd.DataFrame, pbp: pd.DataFrame | None = None) -> dict[tuple[str, str], list[list[float]]]:
    """(pid, game_id) -> one row per quarter (QCOLS). Every quarter of the game is present, so team totals
    (the denominators of target and carry share) are complete even in quarters where the player did nothing."""
    p, tg, car, db, att = _frames(plays)
    k = ["game_id", "qtr"]
    parts = [
        att.groupby([*k, "qb_id"]).agg(att=("play_id", "size"), comp=("complete_pass", "sum"), pass_yds=("passing_yards", "sum"),
                                        pass_td=("pass_touchdown", "sum"), ints=("interception", "sum"), air_q=("air_yards", "sum"),
                                        cpoe_sum=("cpoe", "sum"), cpoe_n=("cpoe", "count")).rename_axis([*k, "pid"]),
        db.groupby([*k, "qb_id"]).agg(dropbacks=("play_id", "size"), sacks=("sack", "sum"), epa_db=("epa", "sum")).rename_axis([*k, "pid"]),
        car.groupby([*k, "rusher_player_id"]).agg(carries=("play_id", "size"), rush_yds=("rushing_yards", "sum"),
                                                  rush_td=("rush_touchdown", "sum"), epa_r=("epa", "sum")).rename_axis([*k, "pid"]),
        tg.groupby([*k, "receiver_player_id"]).agg(targets=("play_id", "size"), rec=("complete_pass", "sum"), rec_yds=("receiving_yards", "sum"),
                                                   rec_td=("pass_touchdown", "sum"), air=("air_yards", "sum"), epa_t=("epa", "sum")).rename_axis([*k, "pid"]),
    ]
    if pbp is not None:  # kneel-downs and spikes count in official stats, but not in EPA
        x = pbp[(pbp["two_point_attempt"].fillna(0) == 0) & pbp["posteam"].notna()].copy()
        x["qtr"] = x["qtr"].astype(int).clip(upper=5)
        kn = x[(x["qb_kneel"].fillna(0) == 1) & x["rusher_player_id"].notna()]
        sp = x[(x["qb_spike"].fillna(0) == 1) & x["passer_player_id"].notna()]
        parts.append(kn.groupby([*k, "rusher_player_id"]).agg(kneels=("play_id", "size"), kneel_yds=("rushing_yards", "sum")).rename_axis([*k, "pid"]))
        parts.append(sp.groupby([*k, "passer_player_id"]).agg(spikes=("play_id", "size")).rename_axis([*k, "pid"]))
    ps = pd.concat(parts, axis=1).fillna(0)
    for c in ("kneels", "kneel_yds", "spikes"):
        if c not in ps:
            ps[c] = 0
    ps["carries"] += ps["kneels"]
    ps["rush_yds"] += ps["kneel_yds"]
    ps["att"] += ps["spikes"]
    team = pd.DataFrame({"team_targets": tg.groupby([*k, "posteam"]).size(), "team_carries": car.groupby([*k, "posteam"]).size(),
                         "team_air": tg.groupby([*k, "posteam"])["air_yards"].sum(min_count=1)}).fillna(0)
    nq = p.groupby("game_id")["qtr"].max().to_dict()
    ps_d = {key: row for key, row in zip(ps.index, ps.to_dict("records"))}
    team_d = {key: row for key, row in zip(team.index, team.to_dict("records"))}
    out = {}
    for gid, pid, tm in player_games[["game_id", "pid", "posteam"]].drop_duplicates().itertuples(index=False):
        rows = []
        for q in range(1, int(nq.get(gid, 4)) + 1):
            s, t = ps_d.get((gid, q, pid), {}), team_d.get((gid, q, tm), {})
            vals = {**{c: s.get(c, 0) for c in QCOLS}, **{c: t.get(c, 0) for c in ("team_targets", "team_carries", "team_air")}}
            vals["snaps"] = vals["team_snaps"] = 0
            rows.append([round(float(vals[c]), 2) if c.startswith("epa") or c == "cpoe_sum" else int(round(float(vals[c]))) for c in QCOLS])
        out[(pid, gid)] = rows
    return out


def play_map(plays: pd.DataFrame) -> dict[tuple[str, str], list[list[int]]]:
    """(pid, game_id) -> [[kind, lane, yards, good, td, qtr, int, scramble], ...]
    kind 0 = pass/target: lane 0-2 (left, middle, right), yards = air yards, good = completed.
    kind 1 = carry: lane 0-6 (left end ... right end), yards = rushing yards, good = successful play."""
    p, tg, car, db, att = _frames(plays)
    out: dict[tuple[str, str], list[list[int]]] = {}

    def put(pid, gid, row):
        out.setdefault((pid, gid), []).append(row)
    cl = lambda v: int(np.clip(0 if pd.isna(v) else v, -10, 50))  # noqa: E731
    for frame, who in ((tg, "receiver_player_id"), (att, "qb_id")):
        f = frame[frame["pass_location"].notna() & frame["air_yards"].notna()]
        for r in f[[who, "game_id", "pass_location", "air_yards", "complete_pass", "pass_touchdown", "qtr", "interception"]].itertuples(index=False):
            put(r[0], r[1], [0, PASS_LANE[r[2]], cl(r[3]), int(r[4] == 1), int(r[5] == 1), int(r[6]), int(r[7] == 1), 0])
    for r in car[["rusher_player_id", "game_id", "run_location", "run_gap", "rushing_yards", "success", "rush_touchdown", "qtr", "qb_scramble"]].itertuples(index=False):
        scr = int(r[8] == 1)
        gap = None if r[2] == "middle" or pd.isna(r[3]) else r[3]
        if scr and gap is None and r[2] in ("left", "right"):
            gap = "end"  # a scramble charted to a side with no gap went outside
        lane = LANES.get((r[2], gap))
        if lane is None:
            continue
        put(r[0], r[1], [1, lane, cl(r[4]), int(r[5] == 1), int(r[6] == 1), int(r[7]), 0, scr])
    return out
