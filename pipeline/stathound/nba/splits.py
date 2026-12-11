"""Per-quarter player lines and shot locations from ESPN play-by-play.

Quarter line columns (same order as the box columns after date/opp/home):
    [min, pts, reb, ast, 3pm, 3pa, fgm, fga, ftm, fta, stl, blk, tov]
Minutes come from substitution events: a player whose first substitution in a period is "out" started it;
one with no substitution is on for the whole period if he was on at the end of the previous one or did
anything in it. Overtime periods are kept as periods 5, 6, ...
"""
from __future__ import annotations

from collections import defaultdict

import numpy as np
import pandas as pd

QCOLS = ["min", "pts", "reb", "ast", "fg3m", "fg3a", "fgm", "fga", "ftm", "fta", "stl", "blk", "tov"]


def _pid(s: pd.Series) -> pd.Series:
    return s.dropna().astype("int64").astype(str).reindex(s.index)


def _prep(pbp: pd.DataFrame) -> pd.DataFrame:
    p = pbp[pbp["season_type"] == 2].copy()
    p["game_id"] = p["game_id"].astype(str)
    p["period"] = p["period"].astype(int)
    p["t"] = p["clock_minutes"].astype(float) * 60 + p["clock_seconds"].astype(float)
    for c in ["shooter_player_id", "assist_player_id", "rebound_player_id", "steal_player_id", "block_player_id",
              "turnover_player_id", "sub_in_player_id", "sub_out_player_id"]:
        p[c] = _pid(p[c])
    return p.sort_values(["game_id", "period", "game_play_number"])


def quarter_lines(pbp: pd.DataFrame) -> dict[tuple[str, str], list[list[float]]]:
    """(pid, game_id) -> one row per period (index 0 = Q1), columns QCOLS."""
    p = _prep(pbp)
    stats: dict[tuple[str, str, int], np.ndarray] = defaultdict(lambda: np.zeros(len(QCOLS)))

    def add(df: pd.DataFrame, col: str, k: str, val=None):
        d = df[df[col].notna()]
        v = d[val] if isinstance(val, str) else pd.Series(1.0 if val is None else val, index=d.index)
        for (pid, gid, per), x in v.groupby([d[col], d["game_id"], d["period"]]).sum().items():
            stats[(pid, gid, per)][QCOLS.index(k)] += x

    fg = p[(p["is_field_goal"] == True) & ~_missed_heave(p)]  # noqa: E712
    ft = p[p["is_free_throw"] == True]  # noqa: E712
    add(p[p["scoring_play"] == True], "shooter_player_id", "pts", "score_value")  # noqa: E712
    add(fg, "shooter_player_id", "fga")
    add(fg[fg["is_made_shot"] == True], "shooter_player_id", "fgm")  # noqa: E712
    add(fg[fg["points_attempted"] == 3], "shooter_player_id", "fg3a")
    add(fg[(fg["points_attempted"] == 3) & (fg["is_made_shot"] == True)], "shooter_player_id", "fg3m")  # noqa: E712
    add(ft, "shooter_player_id", "fta")
    add(ft[ft["scoring_play"] == True], "shooter_player_id", "ftm")  # noqa: E712
    add(p[p["is_rebound"] == True], "rebound_player_id", "reb")  # noqa: E712
    add(p, "assist_player_id", "ast")
    add(p, "steal_player_id", "stl")
    add(p, "block_player_id", "blk")
    add(p[p["is_turnover"] == True], "turnover_player_id", "tov")  # noqa: E712

    # minutes from substitutions, carrying who was on the floor across period breaks
    actors = ["shooter_player_id", "assist_player_id", "rebound_player_id", "steal_player_id", "block_player_id", "turnover_player_id"]
    for gid, gg in p.groupby("game_id", sort=False):
        on_prev: set[str] = set()
        for per, pp in gg.groupby("period", sort=True):
            length = 720.0 if per <= 4 else 300.0
            subs: dict[str, list[tuple[float, str]]] = defaultdict(list)
            for t, i, o in zip(pp["t"], pp["sub_in_player_id"], pp["sub_out_player_id"]):
                if isinstance(i, str):
                    subs[i].append((t, "in"))
                if isinstance(o, str):
                    subs[o].append((t, "out"))
            active = set(pd.unique(pp[actors].to_numpy().ravel()))
            active = {a for a in active if isinstance(a, str)}
            on_end: set[str] = set()
            for pid in set(subs) | active | on_prev:
                ev = subs.get(pid, [])
                if not ev:
                    if pid in on_prev or pid in active:
                        stats[(pid, gid, per)][0] += length / 60
                        on_end.add(pid)
                    continue
                on = ev[0][1] == "out"
                start = length if on else None
                for t, kind in ev:
                    if kind == "in" and not on:
                        on, start = True, t
                    elif kind == "out" and on:
                        stats[(pid, gid, per)][0] += (start - t) / 60
                        on = False
                if on:
                    stats[(pid, gid, per)][0] += start / 60
                    on_end.add(pid)
            on_prev = on_end

    out: dict[tuple[str, str], list[list[float]]] = {}
    nper = p.groupby("game_id")["period"].max().to_dict()
    keys = defaultdict(dict)
    for (pid, gid, per), v in stats.items():
        keys[(pid, gid)][per] = v
    for k, per_map in keys.items():
        n = int(nper.get(k[1], 4))
        out[k] = [[round(float(x), 1) if j == 0 else int(round(x)) for j, x in enumerate(per_map.get(q, np.zeros(len(QCOLS))))]
                  for q in range(1, n + 1)]
    return out


def _missed_heave(p: pd.DataFrame) -> pd.Series:
    """End-of-period heaves that miss don't count as field-goal attempts in the official box (NBA heave rule)."""
    if "type_text" not in p:
        return pd.Series(False, index=p.index)
    return (p["type_text"] == "Heave Jump Shot") & (p["is_made_shot"] != True)  # noqa: E712


def shot_locations(pbp: pd.DataFrame) -> dict[tuple[str, str], list[list[int]]]:
    """(pid, game_id) -> [[x, y, made, is3, period], ...] in ESPN feet (x 0-50 across, y = feet out from the rim)."""
    p = _prep(pbp)
    fg = p[(p["is_field_goal"] == True) & ~_missed_heave(p) & p["shooter_player_id"].notna() & p["coordinate_x_raw"].notna()]  # noqa: E712
    out: dict[tuple[str, str], list[list[int]]] = defaultdict(list)
    for r in fg[["shooter_player_id", "game_id", "coordinate_x_raw", "coordinate_y_raw", "is_made_shot", "points_attempted", "period"]].itertuples(index=False):
        out[(r[0], r[1])].append([int(r[2]), int(min(max(r[3], -5), 47)), int(bool(r[4])), int(r[5] == 3), int(r[6])])
    return out
