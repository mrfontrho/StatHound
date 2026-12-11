"""Team unit profiles: efficiency, style, zones, schedule adjustment."""
from __future__ import annotations

import numpy as np
import pandas as pd

from .util import rank

EFF_METRICS = ["epa_play", "pass_epa", "rush_epa", "success", "explosive",
               "sack_rate", "qb_hit_rate", "third_down", "rz_td", "turnover_rate"]
# For the offense, is higher better? (Defense is the opposite.)
OFF_HIGHER = {"epa_play": True, "pass_epa": True, "rush_epa": True, "success": True,
              "explosive": True, "sack_rate": False, "qb_hit_rate": False, "third_down": True,
              "rz_td": True, "turnover_rate": False}
ADJ_METRICS = ["epa_play", "pass_epa", "rush_epa", "success"]

DEPTHS = [("behind", "Behind LOS"), ("short", "0–9"), ("mid", "10–19"), ("deep", "20+")]
DIRS = ["left", "middle", "right"]


def dirs_for(depth: str) -> list[str]:
    return ["all"] if depth == "deep" else DIRS
GAPS = [("left_end", "Left end"), ("left_in", "Left gaps"), ("middle", "Middle"),
        ("right_in", "Right gaps"), ("right_end", "Right end")]


def prepare(pbp: pd.DataFrame) -> dict[str, pd.DataFrame]:
    pbp = pbp[pbp["season_type"] == "REG"].copy()
    plays = pbp[((pbp["pass"] == 1) | (pbp["rush"] == 1))
                & (pbp["qb_kneel"].fillna(0) == 0) & (pbp["qb_spike"].fillna(0) == 0)
                & (pbp["two_point_attempt"].fillna(0) == 0)
                & pbp["epa"].notna() & pbp["posteam"].notna()].copy()
    plays["garbage"] = ~plays["wp"].between(0.10, 0.90)
    plays["neutral"] = plays["wp"].between(0.20, 0.80) & (plays["half_seconds_remaining"] > 120)
    plays["explosive"] = (((plays["pass"] == 1) & (plays["yards_gained"] >= 20))
                          | ((plays["rush"] == 1) & (plays["yards_gained"] >= 10))).astype(float)
    plays["is_db"] = plays["qb_dropback"].fillna(0) == 1
    plays["hit"] = ((plays["qb_hit"].fillna(0) == 1) | (plays["sack"].fillna(0) == 1)).astype(float)
    plays["to"] = (plays["interception"].fillna(0) + plays["fumble_lost"].fillna(0)).clip(upper=1)
    ay = plays["air_yards"]
    plays["depth"] = np.select([ay < 0, ay < 10, ay < 20, ay >= 20], ["behind", "short", "mid", "deep"], default=None)
    loc, gap = plays["run_location"], plays["run_gap"]
    plays["gap"] = np.select(
        [(loc == "left") & (gap == "end"), (loc == "left") & gap.isin(["tackle", "guard"]), loc == "middle",
         (loc == "right") & gap.isin(["tackle", "guard"]), (loc == "right") & (gap == "end")],
        ["left_end", "left_in", "middle", "right_in", "right_end"], default=None)
    eff = plays[~plays["garbage"]].copy()
    drives = (pbp[pbp["posteam"].notna()]
              .groupby(["game_id", "posteam", "defteam", "fixed_drive"], as_index=False)
              .agg(min_yd=("yardline_100", "min"), result=("fixed_drive_result", "first"), week=("week", "first"),
                   start_wp=("wp", "first")))
    # Same garbage-time rule as plays: drop drives that start with win probability outside 10–90%.
    drives = drives[drives["start_wp"].between(0.10, 0.90) | drives["start_wp"].isna()]
    return {"pbp": pbp, "plays": plays, "eff": eff, "drives": drives}


def unit_table(eff: pd.DataFrame, drives: pd.DataFrame, side: str) -> pd.DataFrame:
    key = "posteam" if side == "off" else "defteam"
    g = eff.groupby(key)
    t = pd.DataFrame({
        "plays": g.size(),
        "epa_play": g["epa"].mean(),
        "success": g["success"].mean(),
        "explosive": g["explosive"].mean(),
        "turnover_rate": g["to"].sum() / g.size(),
    })
    p = eff[eff["pass"] == 1].groupby(key)
    t["pass_epa"] = p["epa"].mean()
    t["dropbacks"] = eff[eff["is_db"]].groupby(key).size()
    t["rush_epa"] = eff[eff["rush"] == 1].groupby(key)["epa"].mean()
    t["carries"] = eff[eff["rush"] == 1].groupby(key).size()
    db = eff[eff["is_db"]].groupby(key)
    t["sack_rate"] = db["sack"].sum() / db.size()
    t["qb_hit_rate"] = db["hit"].sum() / db.size()
    d3 = eff[eff["down"] == 3].groupby(key)
    conv, fail = d3["third_down_converted"].sum(), d3["third_down_failed"].sum()
    t["third_down"] = conv / (conv + fail)
    dkey = "posteam" if side == "off" else "defteam"
    rz = drives[drives["min_yd"] <= 20]
    rzg = rz.groupby(dkey)
    t["rz_td"] = rzg["result"].apply(lambda s: (s == "Touchdown").mean())
    t["rz_trips"] = rzg.size()
    return t


def rank_units(off: pd.DataFrame, de: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    ro, rd = pd.DataFrame(index=off.index), pd.DataFrame(index=de.index)
    for m in EFF_METRICS:
        ro[m] = rank(off[m], OFF_HIGHER[m])
        rd[m] = rank(de[m], not OFF_HIGHER[m])
    return ro, rd


def last_n_games(plays: pd.DataFrame, n: int = 4) -> dict[str, set[str]]:
    games = pd.concat([plays[["game_id", "week", "posteam"]].rename(columns={"posteam": "team"}),
                       plays[["game_id", "week", "defteam"]].rename(columns={"defteam": "team"})]).drop_duplicates()
    out = {}
    for team, grp in games.groupby("team"):
        out[team] = set(grp.sort_values("week")["game_id"].tail(n))
    return out


def filter_last(eff: pd.DataFrame, drives: pd.DataFrame, lastg: dict[str, set[str]], side: str):
    key = "posteam" if side == "off" else "defteam"
    pairs = {(t, g) for t, gs in lastg.items() for g in gs}
    m = [(t, g) in pairs for t, g in zip(eff[key], eff["game_id"])]
    md = [(t, g) in pairs for t, g in zip(drives[key], drives["game_id"])]
    return eff[m], drives[md]


def schedule_adjust(eff: pd.DataFrame, iters: int = 30) -> dict:
    """Opponent-adjust per-game unit means. Returns adjusted values and SOS per metric."""
    out = {}
    for m in ADJ_METRICS:
        sub = eff if m in ("epa_play", "success") else eff[eff["pass" if m == "pass_epa" else "rush"] == 1]
        col = "success" if m == "success" else "epa"
        pg = sub.groupby(["game_id", "posteam", "defteam"])[col].agg(["mean", "size"]).reset_index()
        lg = sub[col].mean()
        teams = sorted(set(pg["posteam"]) | set(pg["defteam"]))
        off_adj = {t: lg for t in teams}
        def_adj = {t: lg for t in teams}
        for _ in range(iters):
            pg["o_adj"] = pg["mean"] - (pg["defteam"].map(def_adj) - lg)
            pg["d_adj"] = pg["mean"] - (pg["posteam"].map(off_adj) - lg)
            off_adj = pg.groupby("posteam").apply(lambda d: np.average(d["o_adj"], weights=d["size"])).to_dict()
            def_adj = pg.groupby("defteam").apply(lambda d: np.average(d["d_adj"], weights=d["size"])).to_dict()
        oa, da = pd.Series(off_adj), pd.Series(def_adj)
        # Strength of schedule: average adjusted strength of opponents faced.
        sos_off = pg.groupby("posteam")["defteam"].apply(lambda s: da.reindex(s).mean())
        sos_def = pg.groupby("defteam")["posteam"].apply(lambda s: oa.reindex(s).mean())
        out[m] = {
            "off": oa, "def": da,
            "off_rank": rank(oa, True), "def_rank": rank(da, False),
            # 1 = toughest schedule: offense faced the best (lowest) defenses
            "sos_off_rank": rank(sos_off, False), "sos_def_rank": rank(sos_def, True),
        }
    return out


def style_table(plays: pd.DataFrame, pbp: pd.DataFrame) -> pd.DataFrame:
    neu = plays[plays["neutral"]]
    t = pd.DataFrame(index=sorted(plays["posteam"].unique()))
    t["proe"] = neu[neu["pass_oe"].notna()].groupby("posteam")["pass_oe"].mean() / 100
    early = neu[neu["down"].isin([1, 2])]
    t["early_pass"] = early.groupby("posteam")["pass"].mean()
    t["shotgun"] = plays[~plays["garbage"]].groupby("posteam")["shotgun"].mean()
    att = plays[(plays["pass_attempt"] == 1) & plays["air_yards"].notna() & (plays["sack"].fillna(0) == 0)]
    t["adot"] = att.groupby("posteam")["air_yards"].mean()
    t["deep_rate"] = att.groupby("posteam")["air_yards"].apply(lambda s: (s >= 20).mean())
    # pace: game-clock seconds between consecutive snaps in the same drive, close games
    s = neu.sort_values(["game_id", "play_id"])
    s = s.assign(prev_t=s.groupby(["game_id", "fixed_drive"])["game_seconds_remaining"].shift(1))
    s["gap_s"] = s["prev_t"] - s["game_seconds_remaining"]
    s = s[(s["gap_s"] > 0) & (s["gap_s"] < 60)]
    t["pace"] = s.groupby("posteam")["gap_s"].mean()
    # 4th & 1–3 in opponent territory, close game: the spots where going for it is a real choice.
    f4 = pbp[(pbp["down"] == 4) & (pbp["ydstogo"] <= 3) & (pbp["yardline_100"] <= 50)
             & pbp["wp"].between(0.2, 0.8) & pbp["play_type"].isin(["pass", "run", "punt", "field_goal"])]
    t["go_rate"] = f4.groupby("posteam")["play_type"].apply(lambda s: s.isin(["pass", "run"]).mean())
    t["go_n"] = f4.groupby("posteam").size()
    # defense-faced style
    t["opp_adot"] = att.groupby("defteam")["air_yards"].mean()
    t["opp_early_pass"] = early.groupby("defteam")["pass"].mean()
    t["opp_proe"] = neu[neu["pass_oe"].notna()].groupby("defteam")["pass_oe"].mean() / 100
    return t


def proe_grid(plays: pd.DataFrame) -> pd.DataFrame:
    neu = plays[plays["neutral"] & plays["pass_oe"].notna() & plays["down"].isin([1, 2, 3])].copy()
    neu["dist"] = pd.cut(neu["ydstogo"], [0, 2, 6, 10, 99], labels=["1–2", "3–6", "7–10", "11+"])
    return (neu.groupby(["posteam", "down", "dist"], observed=False)["pass_oe"]
            .agg(["mean", "size"]).reset_index())


def pass_zones(eff: pd.DataFrame) -> pd.DataFrame:
    att = eff[(eff["pass_attempt"] == 1) & (eff["sack"].fillna(0) == 0) & eff["depth"].notna() & eff["pass_location"].notna()].copy()
    # deep throws are rare (~10% of attempts): pool left/middle/right into one cell so it has a usable sample
    att.loc[att["depth"] == "deep", "pass_location"] = "all"
    lg = att.groupby(["depth", "pass_location"])["epa"].mean()
    rows = []
    for (team, dep, loc), grp in att.groupby(["defteam", "depth", "pass_location"]):
        rows.append({"team": team, "depth": dep, "dir": loc, "n_def": len(grp), "epa_sum": grp["epa"].sum()})
    d = pd.DataFrame(rows)
    d["lg"] = [lg[(a, b)] for a, b in zip(d["depth"], d["dir"])]
    d["epa_allowed"] = (d["epa_sum"] + 25 * d["lg"]) / (d["n_def"] + 25)
    d["def_rank"] = d.groupby(["depth", "dir"])["epa_allowed"].rank(ascending=True, method="min")
    d["def_share"] = d["n_def"] / d["team"].map(d.groupby("team")["n_def"].sum())
    off = att.groupby(["posteam", "depth", "pass_location"])["epa"].agg(["sum", "size"]).reset_index()
    off = off.rename(columns={"size": "n_off", "sum": "off_sum"})
    tot = att.groupby("posteam").size()
    off["share"] = off["n_off"] / off["posteam"].map(tot)
    olg = [lg[(a, b)] for a, b in zip(off["depth"], off["pass_location"])]
    off["off_epa"] = (off["off_sum"] + 25 * pd.Series(olg, index=off.index)) / (off["n_off"] + 25)
    off["off_rank"] = off.groupby(["depth", "pass_location"])["off_epa"].rank(ascending=False, method="min")
    off["share_rank"] = off.groupby(["depth", "pass_location"])["share"].rank(ascending=False, method="min")
    off = off.rename(columns={"posteam": "team", "pass_location": "dir"})
    return d.merge(off, on=["team", "depth", "dir"], how="outer")


def run_gaps(eff: pd.DataFrame) -> pd.DataFrame:
    r = eff[(eff["rush"] == 1) & eff["gap"].notna()]
    lg = r.groupby("gap")["epa"].mean()
    d = r.groupby(["defteam", "gap"])["epa"].agg(["sum", "size"]).reset_index()
    d["epa_allowed"] = (d["sum"] + 25 * d["gap"].map(lg)) / (d["size"] + 25)
    d["def_rank"] = d.groupby("gap")["epa_allowed"].rank(ascending=True, method="min")
    d = d.rename(columns={"defteam": "team", "size": "n_def"})
    d["def_share"] = d["n_def"] / d["team"].map(d.groupby("team")["n_def"].sum())
    o = r.groupby(["posteam", "gap"])["epa"].agg(["sum", "size"]).reset_index().rename(columns={"size": "n_off", "sum": "off_sum"})
    o["share"] = o["n_off"] / o["posteam"].map(r.groupby("posteam").size())
    o["off_epa"] = (o["off_sum"] + 25 * o["gap"].map(lg)) / (o["n_off"] + 25)
    o["off_rank"] = o.groupby("gap")["off_epa"].rank(ascending=False, method="min")
    o["share_rank"] = o.groupby("gap")["share"].rank(ascending=False, method="min")
    o = o.rename(columns={"posteam": "team"})
    return d.merge(o, on=["team", "gap"], how="outer")


def deep_defense(eff: pd.DataFrame) -> pd.DataFrame:
    att = eff[(eff["pass_attempt"] == 1) & (eff["sack"].fillna(0) == 0) & (eff["air_yards"] >= 20)]
    lg = att["epa"].mean()
    d = att.groupby("defteam")["epa"].agg(["sum", "size"])
    d["epa_allowed"] = (d["sum"] + 25 * lg) / (d["size"] + 25)
    d["rank"] = rank(d["epa_allowed"], False)
    return d


def vs_position(eff: pd.DataFrame, positions: pd.Series) -> pd.DataFrame:
    t = eff[(eff["pass_attempt"] == 1) & eff["receiver_player_id"].notna()].copy()
    t["rpos"] = t["receiver_player_id"].map(positions).replace({"FB": "RB"})
    t = t[t["rpos"].isin(["WR", "TE", "RB"])]
    lg = t.groupby("rpos")["epa"].mean()
    d = t.groupby(["defteam", "rpos"])["epa"].agg(["sum", "size"]).reset_index()
    d["epa_allowed"] = (d["sum"] + 30 * d["rpos"].map(lg)) / (d["size"] + 30)
    d["rank"] = d.groupby("rpos")["epa_allowed"].rank(ascending=True, method="min")
    return d.rename(columns={"defteam": "team", "size": "targets"})


def weekly_trend(eff: pd.DataFrame, plays: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    neu = plays[plays["neutral"] & plays["down"].isin([1, 2])]
    off = neu.groupby(["posteam", "week"])["pass"].mean().rename("v").reset_index()
    de = eff.groupby(["defteam", "week"])["epa"].mean().rename("v").reset_index()
    return off, de
