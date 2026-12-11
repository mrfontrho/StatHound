"""NBA player metrics from ESPN box scores (all minutes) plus play-by-play shot zones.

Player rates use all minutes, garbage time included (box scores have no clock split); team stats exclude it.
Rate stats use Basketball-Reference style on-floor estimates built from game totals, summed over games
(ratio-of-sums), so a player's season rate weights each game by his minutes.
"""
from __future__ import annotations

import math

import numpy as np
import pandas as pd

POS_GROUP = {"G": "G", "F": "F", "C": "C"}
MIN_MINUTES, MIN_GAMES = 200, 8
K_FG3, MIN_FG3A = 150, 75      # 3P% shrunk toward league with 150 attempts; percentile only from 75 attempts
MIN_FTA, MIN_RIM = 40, 40
K_PPS = 60                      # player zone points-per-shot shrinkage
POS_METRICS = {
    "G": ["usg", "ts", "fg3", "ft", "ast_pct", "tov_pct", "stl_pct", "unast", "rim_share", "fg3a36"],
    "F": ["usg", "ts", "fg3", "ft", "orb_pct", "drb_pct", "ast_pct", "stl_pct", "blk_pct", "rim_share"],
    "C": ["usg", "ts", "rim_fg", "orb_pct", "drb_pct", "blk_pct", "ast_pct", "tov_pct"],
}
SERIES_METRICS = ["mpg", "usg", "ts", "pts", "fg3a36"]
CHANGE_METRICS = ["mpg", "usg", "ts", "fg3a36"]
LOWER_BETTER = {"tov_pct"}


def game_frame(pb: pd.DataFrame, tb: pd.DataFrame) -> pd.DataFrame:
    """One row per player-game with the team and opponent totals needed for rate estimates."""
    p = pb[(pb["season_type"] == 2) & (pb["did_not_play"] != True) & (pb["minutes"].fillna(0) > 0)].copy()  # noqa: E712
    t = tb[tb["season_type"] == 2].copy()
    t["t_min"] = 0.0
    tmin = p.groupby(["game_id", "team_id"])["minutes"].sum()
    t = t.set_index(["game_id", "team_id"])
    t["t_min"] = tmin.reindex(t.index).fillna(240)
    t = t.reset_index()
    cols = {"field_goals_attempted": "fga", "field_goals_made": "fgm", "three_point_field_goals_attempted": "fg3a",
            "free_throws_attempted": "fta", "total_turnovers": "tov", "offensive_rebounds": "orb",
            "defensive_rebounds": "drb", "team_score": "pts"}
    tt = t[["game_id", "team_id", "t_min", *cols]].rename(columns={k: f"t_{v}" for k, v in cols.items()})
    tt["t_poss"] = tt["t_fga"] - tt["t_orb"] + tt["t_tov"] + 0.44 * tt["t_fta"]
    oo = tt.rename(columns={c: "o_" + c[2:] for c in tt.columns if c.startswith("t_")}).rename(columns={"team_id": "opp_id"})
    t2 = t[["game_id", "team_id", "opponent_team_id"]].rename(columns={"opponent_team_id": "opp_id"})
    tt = tt.merge(t2, on=["game_id", "team_id"]).merge(oo, on=["game_id", "opp_id"], how="left")
    p = p.merge(tt, on=["game_id", "team_id"], how="left")
    p["fg2a_o"] = p["o_fga"] - (t.set_index(["game_id", "team_id"])["three_point_field_goals_attempted"]
                                .reindex(list(zip(p["game_id"], p["opp_id"]))).to_numpy())
    p["pid"] = p["athlete_id"].astype(str)
    p["pos"] = p["athlete_position_abbreviation"].map(POS_GROUP)
    return p


def ratios(g: pd.DataFrame) -> pd.Series:
    """Season (or window) rates from player-game rows, ratio-of-sums."""
    s = g.sum(numeric_only=True)
    mp = s["minutes"]
    fga, fta, tov = s["field_goals_attempted"], s["free_throws_attempted"], s["turnovers"]
    x = {}
    x["games"] = len(g)
    x["minutes"] = mp
    x["mpg"] = mp / len(g) if len(g) else np.nan
    used = g["field_goals_attempted"] + 0.44 * g["free_throws_attempted"] + g["turnovers"]
    tm_used = g["t_fga"] + 0.44 * g["t_fta"] + g["t_tov"]
    x["usg"] = (used * g["t_min"] / 5).sum() / (g["minutes"] * tm_used).sum()
    x["pts36"] = 36 * s["points"] / mp if mp else np.nan
    x["ts"] = s["points"] / (2 * (fga + 0.44 * fta)) if fga + fta else np.nan
    x["fg3"] = s["three_point_field_goals_made"] / s["three_point_field_goals_attempted"] if s["three_point_field_goals_attempted"] else np.nan
    x["fg3a"] = s["three_point_field_goals_attempted"]
    x["fg3a36"] = 36 * x["fg3a"] / mp if mp else np.nan
    # Assist rate: AST / (((MP / (TmMP/5)) * TmFGM) - FGM)
    denom = ((g["minutes"] / (g["t_min"] / 5)) * g["t_fgm"] - g["field_goals_made"]).sum()
    x["ast_pct"] = s["assists"] / denom if denom and not math.isnan(denom) else np.nan
    plays = fga + 0.44 * fta + tov
    x["tov_pct"] = tov / plays if plays else np.nan
    x["ft"] = s["free_throws_made"] / fta if fta else np.nan
    x["fta"] = fta
    share = g["minutes"] / (g["t_min"] / 5)  # share of team time on floor
    x["orb_pct"] = s["offensive_rebounds"] / (share * (g["t_orb"] + g["o_drb"])).sum()
    x["drb_pct"] = s["defensive_rebounds"] / (share * (g["t_drb"] + g["o_orb"])).sum()
    x["stl_pct"] = s["steals"] / (share * g["o_poss"]).sum()
    x["blk_pct"] = s["blocks"] / (share * g["fg2a_o"]).sum()
    x["pts"] = s["points"] / len(g) if len(g) else np.nan
    return pd.Series(x)


def zone_profile(shots: pd.DataFrame) -> pd.DataFrame:
    """Per player zone attempts/makes (all minutes)."""
    s = shots.dropna(subset=["zone", "athlete_id_1"]).copy()
    s["pid"] = s["athlete_id_1"].astype("int64").astype(str)
    s["pv"] = s["made"] * np.where(s["is3"], 3, 2)
    s["unast"] = (s["made"] == 1) & (s["is_assisted"] != True)  # noqa: E712
    return s.groupby(["pid", "zone"]).agg(m=("made", "sum"), n=("made", "size"), p=("pv", "sum"), u=("unast", "sum")).reset_index()


def season_table(p: pd.DataFrame, zp: pd.DataFrame) -> pd.DataFrame:
    rows = []
    for pid, g in p.groupby("pid"):
        r = ratios(g)
        last = g.sort_values("game_date").iloc[-1]
        r["name"], r["team"], r["team_id"], r["pos"] = last["athlete_display_name"], last["team_abbreviation"], last["team_id"], last["pos"]
        rows.append(r.rename(pid))
    t = pd.DataFrame(rows)
    z = zp.pivot_table(index="pid", columns="zone", values=["m", "n"], fill_value=0)
    n_all = z["n"].sum(axis=1)
    t["rim_share"] = (z["n"]["rim"] / n_all).reindex(t.index)
    t["rim_fg"] = (z["m"]["rim"] / z["n"]["rim"].replace(0, np.nan)).reindex(t.index)
    t["rim_n"] = z["n"]["rim"].reindex(t.index)
    t["unast"] = (zp.groupby("pid")["u"].sum() / zp.groupby("pid")["m"].sum().replace(0, np.nan)).reindex(t.index)
    made3 = t["fg3"] * t["fg3a"]
    lg3 = made3.sum() / t["fg3a"].sum()
    t["fg3_s"] = (made3.fillna(0) + K_FG3 * lg3) / (t["fg3a"] + K_FG3)
    t["qualified"] = (t["minutes"] >= MIN_MINUTES) & (t["games"] >= MIN_GAMES) & t["pos"].notna()
    for pos, mets in POS_METRICS.items():
        q = t["qualified"] & (t["pos"] == pos)
        t.loc[t["pos"] == pos, "n_qualified"] = int(q.sum())
        for m in mets:
            vals = t.loc[q, m]
            if m == "rim_fg":
                vals = t.loc[q & (t["rim_n"] >= MIN_RIM), m]
            elif m == "fg3":   # rank the shrunk value, only with enough attempts
                vals = t.loc[q & (t["fg3a"] >= MIN_FG3A), "fg3_s"]
            elif m == "ft":
                vals = t.loc[q & (t["fta"] >= MIN_FTA), m]
            pct = vals.rank(pct=True, ascending=m not in LOWER_BETTER) * 100
            t.loc[pct.index, f"pct_{m}"] = pct.round()
    return t


def recent_change(g: pd.DataFrame, n: int = 5) -> list[dict]:
    """Last n games vs the n before. Notable if |diff| > 2.3 SE (t, ~8 df), SE from game-to-game spread."""
    g = g.sort_values("game_date")
    if len(g) < n + 3:
        return []
    last, prior = g.iloc[-n:], g.iloc[-2 * n:-n]
    a, b = ratios(last), ratios(prior)
    out = []
    for m in CHANGE_METRICS:
        per = lambda w: pd.Series([ratios(w.iloc[[i]])[m] for i in range(len(w))], dtype=float).dropna()  # noqa: E731
        x1, x2 = per(last), per(prior)
        se = math.sqrt(x1.var() / len(x1) + x2.var() / len(x2)) if len(x1) > 2 and len(x2) > 2 else float("nan")
        diff = a[m] - b[m]
        out.append({"metric": m, "last": a[m], "prior": b[m], "diff": diff, "se": se,
                    # 2.3 SE ≈ a 95% t-test with ~8 degrees of freedom (two 5-game windows).
                    "notable": bool(not math.isnan(se) and se > 0 and abs(diff) > 2.3 * se)})
    return out
