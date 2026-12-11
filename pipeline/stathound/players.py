"""Player role and efficiency: weekly series, season percentiles, recent-change flags."""
from __future__ import annotations

import math

import numpy as np
import pandas as pd

POS_METRICS = {
    "WR": ["target_share", "air_share", "epa_target", "yptpa", "croe", "rz_share", "adot"],
    "TE": ["target_share", "air_share", "epa_target", "yptpa", "croe", "rz_share", "adot"],
    "RB": ["rush_share", "epa_carry", "success", "ypc", "target_share", "rz_share"],
    "QB": ["epa_db", "cpoe", "success", "sack_rate", "adot"],
}
# polarity for percentile direction; role/style still ranked "more = higher pct"
LOWER_BETTER = {"sack_rate"}
MIN_SAMPLE = {"WR": ("targets", 25), "TE": ("targets", 20), "RB": ("carries", 50), "QB": ("dropbacks", 150)}
CHANGE_METRICS = {
    "WR": ["target_share", "snap_share", "air_share", "epa_target"],
    "TE": ["target_share", "snap_share", "air_share", "epa_target"],
    "RB": ["rush_share", "snap_share", "target_share", "epa_carry"],
    "QB": ["epa_db", "cpoe", "sack_rate", "adot"],
}
SERIES_METRICS = {
    "WR": ["target_share", "snap_share", "air_share", "epa_target"],
    "TE": ["target_share", "snap_share", "air_share", "epa_target"],
    "RB": ["rush_share", "snap_share", "target_share", "epa_carry"],
    "QB": ["epa_db", "cpoe", "sack_rate", "adot"],
}


def player_frames(plays: pd.DataFrame, roster: pd.DataFrame, snaps: pd.DataFrame | None):
    """Return per-game player stats plus play-level frames for recent-change tests."""
    pos = roster.drop_duplicates("gsis_id", keep="last").set_index("gsis_id")
    p = plays  # all plays (kneels/spikes already removed); garbage time included for player stats
    tg = p[(p["pass_attempt"] == 1) & p["receiver_player_id"].notna() & (p["sack"].fillna(0) == 0)].copy()
    tg["rz"] = (tg["yardline_100"] <= 20).astype(int)
    car = p[((p["rush"] == 1) | (p["qb_scramble"].fillna(0) == 1)) & p["rusher_player_id"].notna()].copy()
    car["rz"] = (car["yardline_100"] <= 20).astype(int)
    db = p[p["is_db"]].copy()
    db["qb_id"] = db["passer_player_id"].fillna(db["rusher_player_id"])
    db = db[db["qb_id"].notna()]

    team_g = pd.DataFrame({
        "team_targets": tg.groupby(["game_id", "posteam"]).size(),
        "team_air": tg.groupby(["game_id", "posteam"])["air_yards"].sum(min_count=1),
        "team_rz_targets": tg.groupby(["game_id", "posteam"])["rz"].sum(),
        "team_pass_att": p[(p["pass_attempt"] == 1) & (p["sack"].fillna(0) == 0)].groupby(["game_id", "posteam"]).size(),
        "team_carries": car.groupby(["game_id", "posteam"]).size(),
        "team_rz_carries": car.groupby(["game_id", "posteam"])["rz"].sum(),
    }).fillna(0).reset_index()

    rec = tg.groupby(["game_id", "posteam", "week", "defteam", "receiver_player_id"]).agg(
        targets=("play_id", "size"), rec=("complete_pass", "sum"), rec_yds=("receiving_yards", "sum"),
        air=("air_yards", "sum"), epa_t=("epa", "sum"), cp_sum=("cp", "sum"), cp_n=("cp", "count"),
        cp_hits=("complete_pass", lambda s: s[tg.loc[s.index, "cp"].notna()].sum()),
        rz_t=("rz", "sum"), rec_td=("pass_touchdown", "sum")).reset_index().rename(columns={"receiver_player_id": "pid"})
    rush = car.groupby(["game_id", "posteam", "week", "defteam", "rusher_player_id"]).agg(
        carries=("play_id", "size"), rush_yds=("rushing_yards", "sum"), epa_r=("epa", "sum"),
        succ_r=("success", "sum"), rz_c=("rz", "sum"), rush_td=("rush_touchdown", "sum"),
        scr=("qb_scramble", "sum")).reset_index().rename(columns={"rusher_player_id": "pid"})
    att = db[(db["pass_attempt"] == 1) & (db["sack"].fillna(0) == 0)]
    qb = db.groupby(["game_id", "posteam", "week", "defteam", "qb_id"]).agg(
        dropbacks=("play_id", "size"), epa_db=("epa", "sum"), sacks=("sack", "sum"), succ_db=("success", "sum")).reset_index().rename(columns={"qb_id": "pid"})
    qa = att.groupby(["game_id", "qb_id"]).agg(cpoe_sum=("cpoe", "sum"), cpoe_n=("cpoe", "count"),
                                              air_q=("air_yards", "sum"), att=("play_id", "size"), comp=("complete_pass", "sum"),
                                              pass_yds=("passing_yards", "sum"), pass_td=("pass_touchdown", "sum"),
                                              ints=("interception", "sum")).reset_index().rename(columns={"qb_id": "pid"})
    qb = qb.merge(qa, on=["game_id", "pid"], how="left")

    keys = ["game_id", "posteam", "week", "defteam", "pid"]
    g = rec.merge(rush, on=keys, how="outer").merge(qb, on=keys, how="outer").fillna(0)
    g = g.merge(team_g, on=["game_id", "posteam"], how="left")

    if snaps is not None and len(snaps):
        pfr = pos["pfr_id"].dropna()
        pfr_to_gsis = pd.Series(pfr.index.values, index=pfr.values)
        s = snaps[snaps["game_type"] == "REG"].copy()
        s["pid"] = s["pfr_player_id"].map(pfr_to_gsis)
        s = s[s["pid"].notna() & (s["offense_snaps"] > 0)]
        s["team_snaps"] = (s["offense_snaps"] / s["offense_pct"].replace(0, np.nan)).round()
        s = s.rename(columns={"team": "posteam"})[["game_id", "pid", "posteam", "week", "opponent", "offense_snaps", "team_snaps"]]
        g = g.merge(s.drop(columns=["posteam", "week", "opponent"]), on=["game_id", "pid"], how="left")
        # games where a player only shows up in snap counts (no touches)
        only = s.merge(g[["game_id", "pid"]], on=["game_id", "pid"], how="left", indicator=True)
        only = only[only["_merge"] == "left_only"].drop(columns="_merge").rename(columns={"opponent": "defteam"})
        if len(only):
            only = only.merge(team_g, on=["game_id", "posteam"], how="left")
            g = pd.concat([g, only], ignore_index=True)
    else:
        g["offense_snaps"], g["team_snaps"] = np.nan, np.nan

    g["position"] = g["pid"].map(pos["position"]).replace({"FB": "RB"})
    g["name"] = g["pid"].map(pos["full_name"])
    g = g[g["position"].isin(["QB", "RB", "WR", "TE"])].copy()
    num = g.columns.difference(["game_id", "posteam", "defteam", "pid", "position", "name", "offense_snaps", "team_snaps"])
    g[num] = g[num].fillna(0)
    return g, {"targets": tg, "carries": car, "dropbacks": db}


def ratios(d: pd.DataFrame) -> dict[str, float]:
    """Ratio-of-sums metrics for any slice of player-games."""
    s = d.sum(numeric_only=True)

    def div(a, b):
        return float(a) / float(b) if b else float("nan")
    return {
        "targets": s.get("targets", 0), "carries": s.get("carries", 0), "dropbacks": s.get("dropbacks", 0),
        "scrambles": s.get("scr", 0),  # both a dropback and a carry: subtract once when adding up volume
        "target_share": div(s["targets"], s["team_targets"]),
        "air_share": div(s["air"], s["team_air"]),
        "rz_share": div(s["rz_t"], s["team_rz_targets"]) if s["targets"] >= s["carries"] else div(s["rz_c"], s["team_rz_carries"]),
        "epa_target": div(s["epa_t"], s["targets"]),
        "yptpa": div(s["rec_yds"], s["team_pass_att"]),
        "croe": div(s["cp_hits"] - s["cp_sum"], s["cp_n"]),
        "adot": div(s["air"], s["targets"]) if s["dropbacks"] == 0 else div(s["air_q"], s["att"]),
        "rush_share": div(s["carries"], s["team_carries"]),
        "epa_carry": div(s["epa_r"], s["carries"]),
        "ypc": div(s["rush_yds"], s["carries"]),
        "success": div(s["succ_db"], s["dropbacks"]) if s["dropbacks"] > 0 else div(s["succ_r"], s["carries"]),
        "snap_share": div(s.get("offense_snaps", 0), s.get("team_snaps", 0)),
        "epa_db": div(s["epa_db"], s["dropbacks"]),
        "cpoe": div(s["cpoe_sum"], s["cpoe_n"]),
        "sack_rate": div(s["sacks"], s["dropbacks"]),
    }


def season_table(g: pd.DataFrame) -> pd.DataFrame:
    rows = []
    for pid, d in g.groupby("pid"):
        r = ratios(d)
        r.update({"pid": pid, "position": d["position"].iloc[0], "name": d["name"].iloc[0],
                  "team": d.sort_values("week")["posteam"].iloc[-1], "games": d["game_id"].nunique()})
        rows.append(r)
    t = pd.DataFrame(rows).set_index("pid")
    t["qualified"] = False
    for posn, (col, n) in MIN_SAMPLE.items():
        m = (t["position"] == posn) & (t[col] >= n)
        t.loc[m, "qualified"] = True
    for posn, mets in POS_METRICS.items():
        q = (t["position"] == posn) & t["qualified"]
        for m in mets:
            vals = t.loc[q, m]
            pct = vals.rank(pct=True, ascending=m not in LOWER_BETTER)
            t.loc[q, f"pct_{m}"] = (pct * 100).round()
        t.loc[t["position"] == posn, "n_qualified"] = int(q.sum())
    return t


def _se_share(p1, n1, p2, n2):
    if not n1 or not n2 or any(math.isnan(x) for x in (p1, p2)):
        return float("nan")
    return math.sqrt(max(p1 * (1 - p1), 1e-6) / n1 + max(p2 * (1 - p2), 1e-6) / n2)


def recent_change(g: pd.DataFrame, pid: str, position: str, playlevel: dict) -> list[dict]:
    d = g[g["pid"] == pid].sort_values("week")
    games = list(d["game_id"])
    if len(games) < 6:
        return []
    last, prior = games[-4:], games[-8:-4]
    a, b = ratios(d[d["game_id"].isin(last)]), ratios(d[d["game_id"].isin(prior)])
    sa, sb = d[d["game_id"].isin(last)].sum(numeric_only=True), d[d["game_id"].isin(prior)].sum(numeric_only=True)
    out = []
    for m in CHANGE_METRICS[position]:
        va, vb = a[m], b[m]
        if any(isinstance(x, float) and math.isnan(x) for x in (va, vb)):
            continue
        if m in ("target_share", "air_share"):
            se = _se_share(va, sa["team_targets"], vb, sb["team_targets"])
        elif m == "rush_share":
            se = _se_share(va, sa["team_carries"], vb, sb["team_carries"])
        elif m == "snap_share":
            se = _se_share(va, sa.get("team_snaps", 0), vb, sb.get("team_snaps", 0))
        elif m == "sack_rate":
            se = _se_share(va, sa["dropbacks"], vb, sb["dropbacks"])
        else:
            frame, idcol, col = {
                "epa_target": ("targets", "receiver_player_id", "epa"),
                "epa_carry": ("carries", "rusher_player_id", "epa"),
                "epa_db": ("dropbacks", "qb_id", "epa"),
                "cpoe": ("dropbacks", "qb_id", "cpoe"),
                "adot": ("dropbacks", "qb_id", "air_yards"),
            }[m]
            pl = playlevel[frame]
            pl = pl[pl[idcol] == pid]
            x1 = pl[pl["game_id"].isin(last)][col].dropna()
            x2 = pl[pl["game_id"].isin(prior)][col].dropna()
            se = math.sqrt(x1.var() / max(len(x1), 1) + x2.var() / max(len(x2), 1)) if len(x1) > 2 and len(x2) > 2 else float("nan")
        # Game-to-game spread inside each window: role stats swing far more than a binomial model implies
        # (game script, injuries around him), so use whichever SE is larger.
        per_game = {gid: ratios(d[d["game_id"] == gid])[m] for gid in last + prior}
        g1 = pd.Series([per_game[x] for x in last], dtype=float).dropna()
        g2 = pd.Series([per_game[x] for x in prior], dtype=float).dropna()
        if len(g1) >= 3 and len(g2) >= 3:
            se_g = math.sqrt(g1.var() / len(g1) + g2.var() / len(g2))
            se = se_g if math.isnan(se) else max(se, se_g)
        diff = va - vb
        # 2 SE: with ~4 metrics × ~300 players, a looser bar flags too much noise.
        notable = bool(not math.isnan(se) and se > 0 and abs(diff) > 2 * se)
        out.append({"metric": m, "last4": va, "prior4": vb, "diff": diff, "se": se, "notable": notable})
    return out
