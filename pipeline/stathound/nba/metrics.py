"""NBA team metrics from ESPN play-by-play.

Conventions (same spirit as the NFL side):
- Regular season only. Rates are ratio-of-sums.
- Garbage time (clock-aware, sticky): in the 4th quarter or OT, a game turns to garbage time once the margin at the
  start of a possession is 25+ with 9+ minutes left, 20+ with 6-9, 15+ with 3-6, or 10+ with under 3 minutes left.
  Once triggered it stays on for the rest of the game. Those possessions are excluded from efficiency and shot stats.
- Shot zones (ESPN raw coordinates: x 0–50 ft across, basket near x=25, y≈5 ft from baseline):
  rim (≤4 ft), short mid (5–13 ft), long mid (14 ft to the arc), corner 3 (3PA with y ≤ 9), above-break 3.
  Heaves (40+ ft) are dropped from zone stats.
- Zone efficiency is points per shot (PPS). Offense is shrunk toward league (k=100 attempts). Opponent PPS allowed
  is mostly noise, so defense is shrunk hard (k=300 for 2s, k=750 for 3s) and the headline defensive zone
  stat is frequency allowed plus "shot quality allowed" (opponent shot mix x league PPS per zone).
"""
from __future__ import annotations

import numpy as np
import pandas as pd


def missed_heave(p: pd.DataFrame) -> pd.Series:
    """End-of-period heaves that miss don't count as field-goal attempts in the official box (NBA heave rule)."""
    if "type_text" not in p:
        return pd.Series(False, index=p.index)
    return (p["type_text"] == "Heave Jump Shot") & (p["is_made_shot"] != True)  # noqa: E712

ZONES = [("rim", "At the rim"), ("short", "Short mid-range"), ("long", "Long mid-range"),
         ("corner3", "Corner 3"), ("above3", "Above-break 3")]
TEAM_METRICS = ["ortg", "drtg", "net", "efg", "tov", "orb", "ftr"]
K_OFF = 100
K_DEF = {"rim": 300, "short": 300, "long": 300, "corner3": 750, "above3": 750}


def prepare(pbp: pd.DataFrame) -> dict[str, pd.DataFrame]:
    p = pbp[pbp["season_type"] == 2].copy()
    p["team_id"] = p["team_id"].astype("Int64")
    p["offense_team_id"] = p["offense_team_id"].astype("Int64")
    games = (p.groupby("game_id")
             .agg(home=("home_team_id", "first"), away=("away_team_id", "first"), date=("game_date", "first"),
                  periods=("period_number", "max"))
             .reset_index())
    games["minutes"] = 48 + 5 * (games["periods"] - 4).clip(lower=0)

    # --- possessions
    pp = p.dropna(subset=["possession_number", "offense_team_id"]).copy()
    pp["margin"] = (pp["home_score"] - pp["away_score"]).astype(float)
    first = pp.sort_values(["game_id", "game_play_number"]).groupby(["game_id", "possession_number", "offense_team_id"])
    poss = first.agg(period=("period_number", "first"), margin=("margin", "first"), home=("home_team_id", "first"),
                     away=("away_team_id", "first"), clock=("start_quarter_seconds_remaining", "first"),
                     seq=("game_play_number", "first")).reset_index()
    pts = (pp[(pp["scoring_play"] == True) & (pp["team_id"] == pp["offense_team_id"])]  # noqa: E712
           .groupby(["game_id", "possession_number", "offense_team_id"])["score_value"].sum())
    poss = poss.merge(pts.rename("pts").reset_index(), on=["game_id", "possession_number", "offense_team_id"], how="left")
    poss["pts"] = poss["pts"].fillna(0)
    poss["off"] = poss["offense_team_id"].astype(int)
    poss["def"] = np.where(poss["off"] == poss["home"], poss["away"], poss["home"]).astype(int)
    m, c = poss["margin"].abs(), poss["clock"].fillna(720)
    trig = (poss["period"] >= 4) & (((c >= 540) & (m >= 25)) | ((c >= 360) & (c < 540) & (m >= 20))
                                  | ((c >= 180) & (c < 360) & (m >= 15)) | ((c < 180) & (m >= 10)))
    poss = poss.assign(trig=trig).sort_values(["game_id", "seq"])
    poss["garbage"] = poss.groupby("game_id")["trig"].cummax().astype(bool)
    poss = poss.drop(columns=["trig"])
    pkey = poss.set_index(["game_id", "possession_number", "offense_team_id"])["garbage"]

    # --- events tagged with garbage flag via their possession
    ev = p.copy()
    ev = ev.merge(pkey.rename("garbage").reset_index(), on=["game_id", "possession_number", "offense_team_id"], how="left")
    ev["garbage"] = ev["garbage"].fillna(False).astype(bool)
    ev["opp"] = np.where((ev["team_id"] == ev["home_team_id"]).fillna(False), ev["away_team_id"], ev["home_team_id"])

    # --- shots
    # missed end-of-period heaves aren't field-goal attempts in the official box (same rule as player splits)
    sh = ev[(ev["shooting_play"] == True) & (ev["is_free_throw"] != True) & ev["team_id"].notna() & ~missed_heave(ev)].copy()  # noqa: E712
    sh["is3"] = sh["points_attempted"] == 3
    dist = sh["shot_distance"].fillna(np.hypot(sh["coordinate_x_raw"] - 25, sh["coordinate_y_raw"] - 5.25))
    sh["dist"] = dist
    sh["zone"] = np.select(
        [sh["is3"] & (sh["coordinate_y_raw"] <= 9), sh["is3"], dist <= 4, dist <= 13],
        ["corner3", "above3", "rim", "short"], default="long")
    sh.loc[dist >= 40, "zone"] = None
    sh["made"] = (sh["score_value"] > 0).astype(int)
    sh["team"] = sh["team_id"].astype(int)
    sh["opp"] = sh["opp"].astype(int)
    return {"ev": ev, "poss": poss, "shots": sh, "games": games}


def team_box(d: dict) -> pd.DataFrame:
    """Per team-game counting stats (offense + defense), garbage time excluded."""
    ev, poss, sh = d["ev"], d["poss"], d["shots"]
    e = ev[~ev["garbage"] & ev["team_id"].notna()].copy()
    e["team"] = e["team_id"].astype(int)
    e["opp"] = e["opp"].astype(int)
    pz = poss[~poss["garbage"]]
    g = pz.groupby(["game_id", "off"]).agg(poss=("pts", "size")).rename_axis(["game_id", "team"])
    g["pts"] = e[e["scoring_play"] == True].groupby(["game_id", "team"])["score_value"].sum()  # noqa: E712
    g["pts"] = g["pts"].fillna(0)
    s = sh[~sh["garbage"]]
    shots = s.groupby(["game_id", "team"]).agg(fga=("made", "size"), fgm=("made", "sum"),
                                               fg3a=("is3", "sum"), fg3m=("made", lambda m: int((m * s.loc[m.index, "is3"]).sum())))
    ast = s[(s["made"] == 1) & (s["is_assisted"] == True)].groupby(["game_id", "team"]).size().rename("astd")  # noqa: E712
    fta = e[e["is_free_throw"] == True].groupby(["game_id", "team"]).size().rename("fta")  # noqa: E712
    tov = e[e["is_turnover"] == True].groupby(["game_id", "team"]).size().rename("tov")  # noqa: E712
    reb = e[(e["is_rebound"] == True) & (e["is_team_play"] != True) & (e["is_deadball_rebound"] != True)]  # noqa: E712
    orb = reb[reb["is_offensive_rebound"] == True].groupby(["game_id", "team"]).size().rename("orb")  # noqa: E712
    drb = reb[reb["is_offensive_rebound"] != True].groupby(["game_id", "team"]).size().rename("drb")  # noqa: E712
    zones = s.dropna(subset=["zone"]).pivot_table(index=["game_id", "team"], columns="zone", values="made", aggfunc="size", fill_value=0)
    zones.columns = [f"z_{c}" for c in zones.columns]
    t = pd.concat([g, shots, ast, fta, tov, orb, drb, zones], axis=1).fillna(0).reset_index()
    opp = d["games"].set_index("game_id")
    t["opp"] = [opp.at[gid, "away"] if opp.at[gid, "home"] == tm else opp.at[gid, "home"] for gid, tm in zip(t["game_id"], t["team"])]
    t["date"] = t["game_id"].map(opp["date"])
    o = t.drop(columns=["opp", "date"]).add_prefix("o_").rename(columns={"o_game_id": "game_id", "o_team": "opp"})
    return t.merge(o, on=["game_id", "opp"], how="left")


def ratios(b: pd.DataFrame) -> pd.Series:
    s = b.sum(numeric_only=True)
    x = {}
    x["ortg"] = 100 * s["pts"] / s["poss"]
    x["drtg"] = 100 * s["o_pts"] / s["o_poss"]
    x["net"] = x["ortg"] - x["drtg"]
    x["efg"] = (s["fgm"] + 0.5 * s["fg3m"]) / s["fga"]
    x["tov"] = s["tov"] / s["poss"]
    x["orb"] = s["orb"] / (s["orb"] + s["o_drb"])
    x["ftr"] = s["fta"] / s["fga"]
    x["d_efg"] = (s["o_fgm"] + 0.5 * s["o_fg3m"]) / s["o_fga"]
    x["d_tov"] = s["o_tov"] / s["o_poss"]
    x["d_orb"] = s["o_orb"] / (s["o_orb"] + s["drb"])
    x["d_ftr"] = s["o_fta"] / s["o_fga"]
    x["three_rate"] = s["fg3a"] / s["fga"]
    x["d_three_rate"] = s["o_fg3a"] / s["o_fga"]
    zt = sum(s.get(f"z_{z}", 0) for z, _ in ZONES)
    x["rim_rate"] = s.get("z_rim", 0) / zt
    x["mid_rate"] = (s.get("z_short", 0) + s.get("z_long", 0)) / zt
    ozt = sum(s.get(f"o_z_{z}", 0) for z, _ in ZONES)
    x["d_rim_rate"] = s.get("o_z_rim", 0) / ozt
    x["ast_rate"] = s["astd"] / s["fgm"]
    x["games"] = b["game_id"].nunique()
    return pd.Series(x)


def team_table(b: pd.DataFrame) -> pd.DataFrame:
    return b.groupby("team").apply(ratios)


# "Defense" stats where a higher number is better for the defense.
DEF_HIGHER = {"d_tov"}
OFF_LOWER = {"tov"}


def rank_table(t: pd.DataFrame) -> pd.DataFrame:
    """1 = best for that unit."""
    r = pd.DataFrame(index=t.index)
    for c in t.columns:
        if c == "games":
            continue
        if c in ("drtg",) or c in OFF_LOWER:
            asc = True
        elif c.startswith("d_"):
            asc = c not in DEF_HIGHER
        else:
            asc = False
        r[c] = t[c].rank(ascending=asc, method="min")
    return r


def pace(d: dict) -> pd.Series:
    """Possessions per 48 minutes (all minutes), both teams averaged."""
    poss = d["poss"].groupby(["game_id", "off"]).size().unstack()
    g = d["games"].set_index("game_id")
    per_game = poss.mean(axis=1) * 48 / g["minutes"].reindex(poss.index)
    rows = []
    for gid, v in per_game.items():
        rows += [(g.at[gid, "home"], v), (g.at[gid, "away"], v)]
    return pd.DataFrame(rows, columns=["team", "pace"]).groupby("team")["pace"].mean()


def last_n(b: pd.DataFrame, n: int) -> pd.DataFrame:
    b = b.sort_values("date")
    return b.groupby("team").tail(n)


def schedule_adjust(b: pd.DataFrame, iters: int = 30) -> dict:
    """Iterative opponent adjustment of per-game offensive and defensive ratings (possession-weighted)."""
    g = b[["game_id", "team", "opp", "pts", "poss"]].copy()
    g["rtg"] = 100 * g["pts"] / g["poss"]
    lg = 100 * g["pts"].sum() / g["poss"].sum()
    teams = sorted(set(g["team"]))
    off = {t: lg for t in teams}
    de = {t: lg for t in teams}
    for _ in range(iters):
        g["o_adj"] = g["rtg"] - (g["opp"].map(de) - lg)
        g["d_adj"] = g["rtg"] - (g["team"].map(off) - lg)
        off = g.groupby("team").apply(lambda x: np.average(x["o_adj"], weights=x["poss"])).to_dict()
        de = g.groupby("opp").apply(lambda x: np.average(x["d_adj"], weights=x["poss"])).to_dict()
    oa, da = pd.Series(off), pd.Series(de)
    net = oa - da
    sos = g.groupby("team")["opp"].apply(lambda s: net.reindex(s).mean())
    return {"lg": lg, "off": oa, "def": da, "net": net,
            "off_rank": oa.rank(ascending=False, method="min"), "def_rank": da.rank(ascending=True, method="min"),
            "net_rank": net.rank(ascending=False, method="min"),
            "sos": sos, "sos_rank": sos.rank(ascending=False, method="min")}  # 1 = toughest


def zone_table(sh: pd.DataFrame) -> pd.DataFrame:
    """Per team zone frequency + points per shot (offense, lightly shrunk) and allowed (defense, heavily shrunk)."""
    s = sh[~sh["garbage"]].dropna(subset=["zone"]).copy()
    s["pv"] = s["made"] * np.where(s["is3"], 3, 2)
    lg = s.groupby("zone")["made"].mean()
    lpps = s.groupby("zone")["pv"].mean()
    o = s.groupby(["team", "zone"]).agg(o_m=("made", "sum"), o_n=("made", "size"), o_p=("pv", "sum"))
    o["o_share"] = o["o_n"] / o.groupby(level=0)["o_n"].transform("sum")
    d = s.groupby(["opp", "zone"]).agg(d_m=("made", "sum"), d_n=("made", "size"), d_p=("pv", "sum"))
    d.index.names = ["team", "zone"]
    d["d_share"] = d["d_n"] / d.groupby(level=0)["d_n"].transform("sum")
    z = o.join(d, how="outer").fillna(0).reset_index()
    z["lg"] = z["zone"].map(lg)
    z["lg_pps"] = z["zone"].map(lpps)
    kd = z["zone"].map(K_DEF)
    z["o_fg"] = z["o_m"] / z["o_n"].replace(0, np.nan)
    z["d_fg"] = z["d_m"] / z["d_n"].replace(0, np.nan)
    z["o_fg_s"] = (z["o_m"] + K_OFF * z["lg"]) / (z["o_n"] + K_OFF)
    z["d_fg_s"] = (z["d_m"] + kd * z["lg"]) / (z["d_n"] + kd)
    z["o_pps"] = (z["o_p"] + K_OFF * z["lg_pps"]) / (z["o_n"] + K_OFF)
    z["d_pps"] = (z["d_p"] + kd * z["lg_pps"]) / (z["d_n"] + kd)
    z["o_rank"] = z.groupby("zone")["o_pps"].rank(ascending=False, method="min")
    z["d_rank"] = z.groupby("zone")["d_pps"].rank(ascending=True, method="min")
    z["o_share_rank"] = z.groupby("zone")["o_share"].rank(ascending=False, method="min")
    z["d_share_rank"] = z.groupby("zone")["d_share"].rank(ascending=False, method="min")
    return z


def shot_quality(z: pd.DataFrame) -> pd.DataFrame:
    """Expected points per shot from shot mix alone (league PPS per zone), for offense and allowed on defense."""
    q = z.assign(oq=z["o_share"] * z["lg_pps"], dq=z["d_share"] * z["lg_pps"]).groupby("team")[["oq", "dq"]].sum()
    q["oq_rank"] = q["oq"].rank(ascending=False, method="min")
    q["dq_rank"] = q["dq"].rank(ascending=True, method="min")
    return q


def league_zones(sh: pd.DataFrame) -> pd.DataFrame:
    s = sh[~sh["garbage"]].dropna(subset=["zone"])
    s = s.assign(pv=s["made"] * np.where(s["is3"], 3, 2))
    lz = s.groupby("zone").agg(mean=("made", "mean"), size=("made", "size"), pps=("pv", "mean"))
    lz["share"] = lz["size"] / lz["size"].sum()
    return lz


def rest_days(schedule: pd.DataFrame) -> dict[tuple[str, str], int]:
    """(team_abbr, game_id) -> days since that team's previous game (0 = back-to-back second night)."""
    rows = []
    for _, g in schedule.iterrows():
        rows += [(g["home_abbreviation"], g["game_id"], g["game_date"]), (g["away_abbreviation"], g["game_id"], g["game_date"])]
    df = pd.DataFrame(rows, columns=["team", "game_id", "date"]).sort_values(["team", "date"])
    df["date"] = pd.to_datetime(df["date"])
    df["rest"] = (df["date"] - df.groupby("team")["date"].shift(1)).dt.days - 1
    return {(t, str(gid)): (None if pd.isna(r) else int(r)) for t, gid, r in zip(df["team"], df["game_id"], df["rest"])}
