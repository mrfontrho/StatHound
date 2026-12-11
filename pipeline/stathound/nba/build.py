"""Build NBA per-screen JSON views into app/public/data/nba."""
from __future__ import annotations

import argparse
import json
import math
import warnings
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd

from ..util import clean, ordinal, signed
from . import metrics as M
from . import splits as S
from . import players as P
from .ingest import fetch
from .registry import BY_ID, as_json

warnings.filterwarnings("ignore", category=DeprecationWarning)
warnings.filterwarnings("ignore", category=FutureWarning)

N = 30  # teams
BANNED = ["will ", "should", "exploit", "advantage", "lock", "smash", "expect"]
ZONE_TXT = {"rim": "at the rim", "short": "from short mid-range", "long": "from long mid-range",
            "corner3": "from the corners (3)", "above3": "from above-break 3"}
ZONE_LABEL = dict(M.ZONES)


def write(out: Path, rel: str, obj) -> None:
    p = out / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(clean(obj), separators=(",", ":"), ensure_ascii=False))


def nfmt(metric: str, v) -> str:
    if v is None or (isinstance(v, float) and (math.isnan(v) or math.isinf(v))):
        return "—"
    unit = BY_ID[metric].unit if metric in BY_ID else metric
    if metric == "net":
        return signed(v, 1)
    if unit == "pct":
        return f"{v * 100:.1f}%"
    return f"{v:.1f}"


def tier(r) -> str:
    if r is None or (isinstance(r, float) and math.isnan(r)):
        return "mid"
    return "good" if r <= 10 else "bad" if r >= 21 else "mid"


def opp_tier(r) -> str:
    return "mid" if r is None or (isinstance(r, float) and math.isnan(r)) else tier(N + 1 - r)


def pct_tier(p, pol) -> str:
    if p is None or (isinstance(p, float) and math.isnan(p)):
        return "role"
    if pol == "style":
        return "style"
    if pol == "role":
        return "role"
    return "good" if p >= 60 else "bad" if p <= 40 else "mid"


# Offense stat -> the defense stat it meets (rows on the matchup screen).
PAIRS = [("ortg", "drtg", "Rating (pts/100)"), ("efg", "d_efg", "Effective FG%"), ("tov", "d_tov", "Turnover rate"),
         ("orb", "d_orb", "Offensive rebounding"), ("ftr", "d_ftr", "Free-throw rate")]


class Builder:
    def __init__(self, season: int, out: Path, cache: Path, today=None):
        self.season, self.out = season, out
        paths = fetch(season, cache)
        self.pbp = pd.read_parquet(paths["pbp"])
        self.tb = pd.read_parquet(paths["team_box"])
        self.pb = pd.read_parquet(paths["player_box"])
        s = pd.read_parquet(paths["schedule"])
        self.sched = s[s["season_type"] == 2].copy()
        self.sched["game_id"] = self.sched["game_id"].astype(str)
        self.today = today or datetime.now(ZoneInfo("America/New_York")).date()

    # ---------- layers ----------
    def layers(self):
        self.d = M.prepare(self.pbp)
        self.box = M.team_box(self.d)
        ids = self.tb.drop_duplicates("team_id").set_index("team_id")
        self.abbr = {int(k): v for k, v in ids["team_abbreviation"].items()}
        self.names = {v: ids.at[k, "team_display_name"] for k, v in self.abbr.items()}
        self.short = {v: ids.at[k, "team_name"] for k, v in self.abbr.items()}
        self.box["team_a"] = self.box["team"].map(self.abbr)
        self.box["opp_a"] = self.box["opp"].map(self.abbr)
        t = M.team_table(self.box)
        t.index = t.index.map(self.abbr)
        self.t = t
        self.r = M.rank_table(t)
        t10 = M.team_table(M.last_n(self.box, 10))
        t10.index = t10.index.map(self.abbr)
        self.r10 = M.rank_table(t10)
        a = M.schedule_adjust(self.box)
        self.adj = {k: (v.rename(index=self.abbr) if isinstance(v, pd.Series) else v) for k, v in a.items()}
        pace = M.pace(self.d)
        self.pace = pace.rename(index=self.abbr)
        self.pace_rank = self.pace.rank(ascending=False, method="min")
        z = M.zone_table(self.d["shots"])
        z["team"] = z["team"].map(self.abbr)
        self.z = z
        self.lz = M.league_zones(self.d["shots"])
        q = M.shot_quality(self.z.assign(team=self.z["team"]))
        self.sq = q
        # home-court edge per side and per-game rating noise, from this season's games
        gm = self.d["games"].set_index("game_id")
        bx = self.box.assign(rtg=100 * self.box["pts"] / self.box["poss"],
                             home=self.box["team"].to_numpy() == gm["home"].reindex(self.box["game_id"]).to_numpy())
        hr = bx.groupby("home").apply(lambda x: 100 * x["pts"].sum() / x["poss"].sum())
        self.hca = float((hr.get(True, 0) - hr.get(False, 0)) / 2)
        self.sd = float(bx["rtg"].std())
        self.gp = self.box.groupby("team_a")["game_id"].nunique()
        self.rest = M.rest_days(self.sched)
        done = self.sched[self.sched["status_type_completed"] == True]  # noqa: E712
        self.done = done
        self.records = {}
        for tm in self.names:
            w = l = 0
            for _, g in done[(done["home_abbreviation"] == tm) | (done["away_abbreviation"] == tm)].iterrows():
                hs, as_ = int(g["home_score"]), int(g["away_score"])
                won = (hs > as_) if g["home_abbreviation"] == tm else (as_ > hs)
                w, l = w + won, l + (not won)
            self.records[tm] = f"{w}–{l}"
        played = set(self.pbp["game_id"].astype(str))
        self.through = str(self.sched[self.sched["game_id"].isin(played)]["game_date"].max())
        # players
        self.pg = P.game_frame(self.pb, self.tb)
        self.zp = P.zone_profile(self.d["shots"])
        self.ps = P.season_table(self.pg, self.zp)
        self.availability()

    def availability(self):
        """Box-score availability: trailing team games a regular player has missed, and recent minutes."""
        self.team_games = {tm: list(self.box[self.box["team_a"] == tm].sort_values("date")["game_id"].astype(str)) for tm in self.t.index}
        played = self.pg.assign(gid=self.pg["game_id"].astype(str)).groupby("pid")["gid"].apply(set)
        self.missed, self.outs = {}, {}
        for pid, r in self.ps.iterrows():
            tg = self.team_games.get(r["team"], [])
            have = played.get(pid, set())
            k = 0
            for gid in reversed(tg):
                if gid in have:
                    break
                k += 1
            self.missed[pid] = k
            if k >= 1 and r["mpg"] >= 15 and r["games"] >= 5:
                self.outs.setdefault(r["team"], []).append(
                    {"id": pid, "name": r["name"], "mpg": round(float(r["mpg"]), 1), "missed": k,
                     "txt": f"Missed last {k} game{'s' if k != 1 else ''} · {r['mpg']:.1f} min/game"})
        for tm in self.outs:
            self.outs[tm].sort(key=lambda x: -x["mpg"])

    # ---------- helpers ----------
    def zone_cells(self, team: str, side: str, share_of: str | None = None) -> list[dict]:
        """side 'o' = team's own offense; 'd' = team's defense. share_of: team whose shot share to show (matchup)."""
        out = []
        for zid, lab in M.ZONES:
            row = self.z[(self.z["team"] == team) & (self.z["zone"] == zid)]
            sh = self.z[(self.z["team"] == (share_of or team)) & (self.z["zone"] == zid)]
            share_col = "o_share" if (share_of or side == "o") else "d_share"
            out.append({
                "zone": zid, "label": lab,
                "fg": row[f"{side}_fg"].iloc[0] if len(row) else None,
                "pps": row[f"{side}_pps"].iloc[0] if len(row) else None,
                "rank": row[f"{side}_rank"].iloc[0] if len(row) else None,
                "n": int(row[f"{side}_n"].iloc[0]) if len(row) else 0,
                "share": sh[share_col].iloc[0] if len(sh) else 0,
                "shareRank": (sh["o_share_rank" if share_col == "o_share" else "d_share_rank"].iloc[0] if len(sh) else None),
                "lgFg": round(float(self.lz.at[zid, "mean"]), 4), "lgShare": float(self.lz.at[zid, "share"]),
                "lgPps": round(float(self.lz.at[zid, "pps"]), 4),
            })
        return out

    def edge(self, o: str, d: str, home: bool | None = None) -> dict:
        """Expected offense vs league (pts/100): schedule-adjusted offense + defense + home court, with a 2-SE band."""
        a = self.adj
        oa, da = a["off"][o] - a["lg"], a["def"][d] - a["lg"]
        h = 0.0 if home is None else (self.hca if home else -self.hca)
        se = self.sd * math.sqrt(1 / self.gp.get(o, 1) + 1 / self.gp.get(d, 1))
        e = float(oa + da + h)
        return {"off": o, "def": d, "o": a["off_rank"][o], "d": a["def_rank"][d],
                "oVal": signed(oa, 1), "dVal": signed(da, 1), "hVal": signed(h, 1), "edge": e,
                "band": round(2 * se, 1), "clear": bool(abs(e) > 2 * se),
                "clash": float(min(oa, -da))}

    def rest_txt(self, team: str, gid: str) -> str:
        r = self.rest.get((team, gid))
        if r is None:
            return f"{team}: first game of the season"
        if r == 0:
            return f"{team}: 2nd night of a back-to-back"
        return f"{team}: {r} day{'s' if r != 1 else ''} of rest"

    def main_zone(self, pid: str):
        z = self.zp[self.zp["pid"] == pid]
        if not len(z) or z["n"].sum() < 30:
            return None
        z = z.assign(share=z["n"] / z["n"].sum())
        top = z.sort_values("share", ascending=False).iloc[0]
        return top["zone"], float(top["share"]), int(top["n"])

    def zone_pps(self, pid: str):
        """Player's zones with shrunk points per shot (toward league), share and attempts."""
        z = self.zp[self.zp["pid"] == pid]
        if not len(z) or z["n"].sum() < 30:
            return None
        lp = z["zone"].map(self.lz["pps"])
        return z.assign(share=z["n"] / z["n"].sum(), pps=(z["p"] + P.K_PPS * lp) / (z["n"] + P.K_PPS), lg=lp)

    def main_zone(self, pid: str):
        z = self.zone_pps(pid)
        if z is None:
            return None
        top = z.sort_values("share", ascending=False).iloc[0]
        return top["zone"], float(top["share"]), int(top["n"])

    def player_card(self, pid: str, d: str) -> dict | None:
        """Where the player's shots go meets how often and how well the opponent lets that zone be used.
        gap = shot-weighted (opponent PPS allowed − league PPS), pts per 100 of his shots, over his main zones."""
        r = self.ps.loc[pid]
        z = self.zone_pps(pid)
        if z is None or pd.isna(r.get("pct_ts")):
            return None
        z = z[(z["share"] >= 0.15) & (z["n"] >= 25)]
        if not len(z):
            return None
        dz = self.z[self.z["team"] == d].set_index("zone")
        z = z.assign(d_pps=z["zone"].map(dz["d_pps"]), d_rank=z["zone"].map(dz["d_rank"]),
                     d_share=z["zone"].map(dz["d_share"]), d_share_rank=z["zone"].map(dz["d_share_rank"]))
        z["opp_gap"] = 100 * (z["d_pps"] - z["lg"])
        z["own_gap"] = 100 * (z["pps"] - z["lg"])
        gap = float((z["share"] * z["opp_gap"]).sum() / z["share"].sum())
        top = z.sort_values("share", ascending=False).iloc[0]
        zid, orank = top["zone"], top["d_rank"]
        return {"id": pid, "name": r["name"], "pos": r["pos"], "team": r["team"],
                "stat": f"Usage {r['usg'] * 100:.0f}% · TS {r['ts'] * 100:.1f}% ({ordinal(r['pct_ts'])} pct among {r['pos']}s)",
                "pct": r["pct_ts"], "pctTier": pct_tier(r["pct_ts"], "higher"),
                "opp": f"Most shots {ZONE_TXT[zid]} ({top['share'] * 100:.0f}%, {top['pps']:.2f} pts/shot; league {top['lg']:.2f}). "
                       f"{d} allows {top['d_pps']:.2f} there · {ordinal(orank)} of {N}",
                "gap": round(gap, 1), "gapTxt": f"{signed(gap, 1)} pts per 100 of his shots vs a league-average defense",
                "oppRank": orank, "oppTier": opp_tier(orank), "usg": r["usg"], "zone": zid,
                "own": round(float(top["own_gap"]), 1), "out": self.missed.get(pid, 0)}

    def watch(self, o: str, d: str) -> list[dict]:
        t = self.ps[(self.ps["team"] == o) & self.ps["qualified"]]
        t = t[t.index.map(lambda p: self.missed.get(p, 0) == 0)]
        t = t.assign(load=t["usg"] * t["mpg"]).sort_values("load", ascending=False).head(3)
        return [c for c in (self.player_card(pid, d) for pid in t.index) if c]

    def facts(self, o: str, d: str) -> list[dict]:
        c = []
        for zid, _ in M.ZONES:
            oz = self.z[(self.z["team"] == o) & (self.z["zone"] == zid)]
            dz = self.z[(self.z["team"] == d) & (self.z["zone"] == zid)]
            if not len(oz) or not len(dz):
                continue
            osr, dsr = oz["o_share_rank"].iloc[0], dz["d_share_rank"].iloc[0]
            lgs = float(self.lz.at[zid, "share"])
            if osr <= 10 and dsr <= 10 and oz["o_share"].iloc[0] >= 1.15 * lgs and dz["d_share"].iloc[0] >= 1.1 * lgs:
                c.append((2 + (20 - osr - dsr) / N,
                          f"{o} takes {oz['o_share'].iloc[0] * 100:.0f}% of its shots {ZONE_TXT[zid]} ({ordinal(osr)} most). "
                          f"{d} lets opponents take {dz['d_share'].iloc[0] * 100:.0f}% there ({ordinal(dsr)} most; league {lgs * 100:.0f}%).", "zone"))
        r, t = self.r, self.t
        if r.at[o, "orb"] <= 8 and r.at[d, "d_orb"] >= 22:
            c.append((1.5, f"{o} rebounds {t.at[o, 'orb'] * 100:.1f}% of its misses ({ordinal(r.at[o, 'orb'])}). "
                           f"{d} allows opponents {t.at[d, 'd_orb'] * 100:.1f}% ({ordinal(r.at[d, 'd_orb'])}).", "orb"))
        if r.at[d, "d_tov"] <= 8 and r.at[o, "tov"] >= 22:
            c.append((1.5, f"{d} forces turnovers on {t.at[d, 'd_tov'] * 100:.1f}% of possessions ({ordinal(r.at[d, 'd_tov'])}). "
                           f"{o} turns it over on {t.at[o, 'tov'] * 100:.1f}% ({ordinal(r.at[o, 'tov'])}).", "tov"))
        if r.at[o, "ftr"] <= 8 and r.at[d, "d_ftr"] >= 22:
            c.append((1.4, f"{o} gets to the line {t.at[o, 'ftr'] * 100:.0f} times per 100 shots ({ordinal(r.at[o, 'ftr'])}). "
                           f"{d} allows {t.at[d, 'd_ftr'] * 100:.0f} ({ordinal(r.at[d, 'd_ftr'])}).", "ftr"))
        c.sort(key=lambda x: -x[0])
        out = [{"text": x[1], "kind": x[2]} for x in c[:2]]
        if not out:
            out = [{"text": f"{o}'s offense ranks {ordinal(r.at[o, 'ortg'])} in points per 100 possessions; "
                            f"{d}'s defense ranks {ordinal(r.at[d, 'drtg'])}.", "kind": "none"}]
        for f in out:
            assert not any(b in f["text"].lower() for b in BANNED), f["text"]
        return out

    def side(self, o: str, d: str, gid: str, home: bool | None = None) -> dict:
        rows = []
        for om, dm, lab in PAIRS:
            row = {"id": om, "label": lab, "o": self.r.at[o, om], "d": self.r.at[d, dm],
                   "oVal": nfmt(om if om != "ortg" else "ortg", self.t.at[o, om]),
                   "dVal": nfmt(dm.replace("d_", "") if dm != "drtg" else "drtg", self.t.at[d, dm]),
                   "o4": self.r10.at[o, om], "d4": self.r10.at[d, dm]}
            if om == "ortg":
                row["oAdj"], row["dAdj"] = self.adj["off_rank"][o], self.adj["def_rank"][d]
            rows.append(row)
        e = self.edge(o, d, home)
        return {"off": o, "def": d, "rows": rows, "facts": self.facts(o, d),
                "zones": self.zone_cells(d, "d", share_of=o), "players": self.watch(o, d),
                "trend": f"Last 10 games: {o} offense ranks {ordinal(self.r10.at[o, 'ortg'])} in rating (season {ordinal(self.r.at[o, 'ortg'])}); "
                         f"{d} defense ranks {ordinal(self.r10.at[d, 'drtg'])} (season {ordinal(self.r.at[d, 'drtg'])}).",
                "sos": f"{o} has played the {ordinal(self.adj['sos_rank'][o])}-toughest schedule; {d} the {ordinal(self.adj['sos_rank'][d])}-toughest.",
                "mismatch": e["edge"], "clash": e["clash"], "oAdjRank": e["o"], "dAdjRank": e["d"], "edge": e,
                "shotQ": {"o": round(float(self.sq.at[o, "oq"]), 3), "oRank": self.sq.at[o, "oq_rank"],
                          "d": round(float(self.sq.at[d, "dq"]), 3), "dRank": self.sq.at[d, "dq_rank"]},
                "out": self.outs.get(o, [])[:4]}

    # ---------- views ----------
    def build_days(self) -> list[str]:
        """Yesterday (with finals) plus the next 5 game days. The app picks the day by the device's date."""
        start = self.today - pd.Timedelta(days=1)
        sd = pd.to_datetime(self.sched["game_date"]).dt.date
        up = self.sched[sd >= start]
        days = sorted(str(x) for x in up["game_date"].unique())[:6]
        for day in days:
            games, cands = [], []
            for _, g in up[up["game_date"].astype(str) == day].sort_values("start_date").iterrows():
                a, h, gid = g["away_abbreviation"], g["home_abbreviation"], g["game_id"]
                if a not in self.t.index or h not in self.t.index:
                    continue
                final = None
                if g["status_type_completed"] == True:  # noqa: E712
                    final = {"away": int(g["away_score"]), "home": int(g["home_score"])}
                sa, sh = self.side(a, h, gid, False), self.side(h, a, gid, True)
                mm = {"game_id": gid, "away": a, "home": h, "awayName": self.names.get(a), "homeName": self.names.get(h),
                      "awayRecord": self.records.get(a), "homeRecord": self.records.get(h), "start": g["start_date"], "date": str(g["game_date"]),
                      "final": final, "sides": [sa, sh], "rest": [self.rest_txt(a, gid), self.rest_txt(h, gid)],
                      "restDays": [self.rest.get((a, gid)), self.rest.get((h, gid))], "through": self.through, "hca": round(self.hca, 1),
                      "pace": [{"team": x, "v": self.pace[x], "rank": self.pace_rank[x]} for x in (a, h)]}
                write(self.out, f"game/{gid}.json", mm)
                games.append({"game_id": gid, "away": a, "home": h, "awayRecord": self.records.get(a), "homeRecord": self.records.get(h),
                              "start": g["start_date"], "final": final, "edges": [sa["edge"], sh["edge"]],
                              "mismatch": max(sa["mismatch"], sh["mismatch"]), "clash": max(sa["clash"], sh["clash"]),
                              "b2b": [x for x in (a, h) if self.rest.get((x, gid)) == 0],
                              "out": [len(self.outs.get(a, [])), len(self.outs.get(h, []))]})
                if final is None:
                    cands += [(gid, a, h), (gid, h, a)]
            if not games:
                continue
            live = [x for x in games if x["final"] is None]
            spot = []
            if live:
                top = sorted(live, key=lambda x: -x["mismatch"])[:3]
                spot = [{"game_id": x["game_id"], "kind": "mismatch"} for x in top]
                clash = max(live, key=lambda x: x["clash"])
                if clash["clash"] > 0:
                    spot = [x for x in spot if x["game_id"] != clash["game_id"]][:3]
                    spot.insert(0, {"game_id": clash["game_id"], "kind": "clash"})
            write(self.out, f"day/{day}.json", {"date": day, "through": self.through, "games": games, "spotlight": spot,
                                                 "featured": self.featured(cands), "hca": round(self.hca, 1)})
        return days

    def featured(self, cands) -> list[dict]:
        """Efficient lead options (TS ≥ 60th pct, usage ≥ 20%) whose shot diet meets a defense that gives up
        above-league points per shot there. At most one per game."""
        out = []
        for gid, o, d in cands:
            q = self.ps[(self.ps["team"] == o) & self.ps["qualified"] & (self.ps["usg"] >= 0.20) & (self.ps["pct_ts"] >= 60)]
            for pid in q.index:
                if self.missed.get(pid, 0):
                    continue
                c = self.player_card(pid, d)
                if c and c["gap"] >= 2.0:
                    out.append({**c, "game_id": gid, "oppTeam": d, "score": c["gap"] + c["pct"] / 50})
        out.sort(key=lambda x: -x["score"])
        res, seen = [], set()
        for c in out:
            if c["game_id"] not in seen:
                seen.add(c["game_id"])
                res.append(c)
        return res[:5]

    def build_teams(self):
        t, r, a = self.t, self.r, self.adj
        lg = a["lg"]
        rows = []
        for tm in t.index:
            def card(m, src="o"):
                return {"id": m, "label": BY_ID[m.replace("d_", "")].label if m.replace("d_", "") in BY_ID else m,
                        "val": nfmt(m.replace("d_", ""), t.at[tm, m]), "rank": r.at[tm, m], "tier": tier(r.at[tm, m])}

            ENDS = {"pace": ("Slow", "Fast"), "three_rate": ("Few 3s", "Many 3s"), "rim_rate": ("Rarely", "Often"), "ast_rate": ("Isolation", "Ball movement"),
                    "shot_quality": ("Good looks", "Tough shots"), "d_three_rate": ("Few 3s", "Many 3s"), "d_rim_rate": ("Rarely", "Often")}

            def chip(cid, title, sub, rk=None):
                c = {"id": cid, "title": title, "sub": sub, "lo": ENDS[cid][0], "hi": ENDS[cid][1]}
                if rk is not None:
                    c["rank"], c["pos"] = int(rk), round(1 - (rk - 1) / (N - 1), 3)
                return c

            def word(rk, hi, lo, mid):
                return hi if rk <= 8 else lo if rk >= 23 else mid
            pr = self.pace_rank[tm]
            off_chips = [
                chip("pace", word(pr, "Fast pace", "Slow pace", "Average pace"), f"{self.pace[tm]:.1f} possessions/48 · {ordinal(pr)} fastest", pr),
                chip("three_rate", word(r.at[tm, "three_rate"], "Three-heavy", "Few threes", "Balanced shot mix"),
                     f"{t.at[tm, 'three_rate'] * 100:.0f}% of shots are 3s · {ordinal(r.at[tm, 'three_rate'])} most", r.at[tm, "three_rate"]),
                chip("rim_rate", word(t["rim_rate"].rank(ascending=False)[tm], "Attacks the rim", "Rarely at the rim", "Average rim volume"),
                     f"{t.at[tm, 'rim_rate'] * 100:.0f}% of shots at the rim · {ordinal(t['rim_rate'].rank(ascending=False, method='min')[tm])} most", t["rim_rate"].rank(ascending=False, method="min")[tm]),
                chip("ast_rate", word(r.at[tm, "ast_rate"], "Ball movement", "Isolation-leaning", "Average ball movement"),
                     f"{t.at[tm, 'ast_rate'] * 100:.0f}% of makes assisted · {ordinal(r.at[tm, 'ast_rate'])} most", r.at[tm, "ast_rate"]),
            ]
            d3 = t["d_three_rate"].rank(ascending=False, method="min")[tm]
            drim = t["d_rim_rate"].rank(ascending=False, method="min")[tm]
            dq, dqr = self.sq.at[tm, "dq"], self.sq.at[tm, "dq_rank"]
            def_chips = [
                chip("shot_quality", word(dqr, "Allows tough shots", "Allows good looks", "Average shot quality allowed"),
                     f"Opponent shot mix worth {dq:.3f} pts/shot at league rates · {ordinal(dqr)} best", dqr),
                chip("d_three_rate", word(d3, "Gives up threes", "Runs teams off the line", "Average 3s allowed"),
                     f"Opponents take {t.at[tm, 'd_three_rate'] * 100:.0f}% of shots from 3 · {ordinal(d3)} most", d3),
                chip("d_rim_rate", word(drim, "Leaky at the rim", "Protects the rim", "Average rim volume allowed"),
                     f"Opponents take {t.at[tm, 'd_rim_rate'] * 100:.0f}% of shots at the rim · {ordinal(drim)} most", drim),
            ]
            tb = self.box[self.box["team_a"] == tm].sort_values("date")
            g_net = (100 * tb["pts"] / tb["poss"] - 100 * tb["o_pts"] / tb["o_poss"]).to_numpy()
            roll = pd.Series(g_net).rolling(5, min_periods=3).mean()
            trend = [{"week": i + 1, "v": float(v)} for i, v in enumerate(roll) if not pd.isna(v)]
            sched = []
            ts = self.sched[(self.sched["home_abbreviation"] == tm) | (self.sched["away_abbreviation"] == tm)].sort_values("start_date")
            for _, g in ts.iterrows():
                home = g["home_abbreviation"] == tm
                opp = g["away_abbreviation"] if home else g["home_abbreviation"]
                res = None
                if g["status_type_completed"]:
                    my, th = (int(g["home_score"]), int(g["away_score"])) if home else (int(g["away_score"]), int(g["home_score"]))
                    res = f"{'W' if my > th else 'L'} {my}–{th}"
                sched.append({"date": str(g["game_date"]), "opp": opp, "home": bool(home), "result": res, "game_id": g["game_id"],
                              "rest": self.rest.get((tm, g["game_id"])), "oppNetRank": a["net_rank"].get(opp)})
            nxt = [s for s in sched if not s["result"] and s["date"] >= str(self.today)][:8]
            obj = {"team": tm, "name": self.names[tm], "record": self.records.get(tm), "through": self.through,
                   "net": signed(t.at[tm, "net"], 1), "netRank": r.at[tm, "net"], "adjNet": signed(a["net"][tm], 1), "adjNetRank": a["net_rank"][tm],
                   "net10Rank": self.r10.at[tm, "net"], "sosRank": a["sos_rank"][tm],
                   "offense": {"chips": off_chips, "eff": [card(m) for m in ["ortg", "efg", "tov", "orb", "ftr"]],
                               "zones": self.zone_cells(tm, "o"), "adjRank": a["off_rank"][tm], "last10Rank": self.r10.at[tm, "ortg"]},
                   "defense": {"chips": def_chips, "eff": [card(m) for m in ["drtg", "d_efg", "d_tov", "d_orb", "d_ftr"]],
                               "zones": self.zone_cells(tm, "d"), "adjRank": a["def_rank"][tm], "last10Rank": self.r10.at[tm, "drtg"]},
                   "trend": {"title": "Net rating, 5-game rolling average", "sub": "Point margin per 100 possessions. Above 0 = outscoring opponents.",
                             "points": trend, "league": 0, "unit": "rtg", "invert": False},
                   "out": self.outs.get(tm, []), "upcoming": nxt, "results": [s for s in sched if s["result"]][::-1]}
            write(self.out, f"team/{tm}.json", obj)
            rows.append({"team": tm, "name": self.names[tm], "record": self.records.get(tm),
                         "offAdj": a["off"][tm] - lg, "defAdj": a["def"][tm] - lg, "net": t.at[tm, "net"], "adjNet": a["net"][tm],
                         "ortg": t.at[tm, "ortg"], "drtg": t.at[tm, "drtg"], "pace": self.pace[tm], "three": t.at[tm, "three_rate"],
                         "rk": {"offAdj": a["off_rank"][tm], "defAdj": a["def_rank"][tm], "adjNet": a["net_rank"][tm], "net": r.at[tm, "net"],
                                "ortg": r.at[tm, "ortg"], "drtg": r.at[tm, "drtg"], "pace": self.pace_rank[tm]}})
        write(self.out, "teams.json", {"through": self.through, "lgRtg": lg, "rows": rows})

    TABLE_COLS = {"G": ["usg", "ts", "ast_pct"], "F": ["usg", "ts", "drb_pct"], "C": ["usg", "ts", "blk_pct"]}

    def build_players(self) -> list[dict]:
        index, table = [], {}
        qlines, shotlocs = S.quarter_lines(self.pbp), S.shot_locations(self.pbp)
        team_games = {tm: list(self.box[self.box["team_a"] == tm].sort_values("date")["game_id"]) for tm in self.t.index}
        nxt = {}
        up = self.sched[(self.sched["status_type_completed"] != True) & (pd.to_datetime(self.sched["game_date"]).dt.date >= self.today)].sort_values("start_date")  # noqa: E712
        for _, g in up.iterrows():
            for tm, opp, home in ((g["home_abbreviation"], g["away_abbreviation"], True), (g["away_abbreviation"], g["home_abbreviation"], False)):
                nxt.setdefault(tm, (opp, home, g["game_id"], str(g["game_date"])))
        for pid, r in self.ps.iterrows():
            if r["minutes"] < 60 or pd.isna(r["pos"]):
                continue
            g = self.pg[self.pg["pid"] == pid].sort_values("game_date")
            tm = r["team"]
            order = {str(x): i + 1 for i, x in enumerate(team_games.get(tm, []))}
            games = []
            for _, row in g.iterrows():
                x = P.ratios(g[g["game_id"] == row["game_id"]])
                idx = order.get(str(row["game_id"]))
                if idx is None:
                    continue
                games.append({"week": idx, "opp": row["opponent_team_abbreviation"], **{m: x[m] for m in P.SERIES_METRICS}})
            pct = []
            for m in P.POS_METRICS[r["pos"]]:
                p = r.get(f"pct_{m}")
                pol = BY_ID[m].polarity
                val = nfmt(m, r[m])
                if m == "fg3":
                    val += f" on {int(r['fg3a'])}"
                elif m == "ft":
                    val += f" on {int(r['fta'])}"
                elif m == "rim_fg" and not pd.isna(r["rim_n"]):
                    val += f" on {int(r['rim_n'])}"
                pct.append({"id": m, "label": BY_ID[m].label, "val": val, "pct": None if pd.isna(p) else p,
                            "polarity": pol, "tier": pct_tier(p, pol)})
            change = P.recent_change(g)
            for c in change:
                m = c["metric"]
                c["label"], c["polarity"] = BY_ID[m].label, BY_ID[m].polarity
                c["now"], c["prior"] = nfmt(m, c["last"]), nfmt(m, c["prior"])
                mult = 100 if BY_ID[m].unit == "pct" else 1
                unit = " pts" if BY_ID[m].unit == "pct" else ""
                c["delta"] = f"{signed(c['diff'] * mult, 1)}{unit}" + (f" ± {2 * c['se'] * mult:.1f}" if not pd.isna(c["se"]) else "")
            # every game, oldest first, compact, for the Stat lines card (singles, combos like PRA, and rates):
            # [date, opp, home, min, pts, reb, ast, 3pm, 3pa, fgm, fga, ftm, fta, stl, blk, tov, usg_num, usg_den, rest]
            # rest = the team's days off before that game (from the team schedule; -1 = unknown)
            # usage = sum(usg_num) / sum(usg_den), ratio-of-sums like the season figure
            bc = ["minutes", "points", "rebounds", "assists", "three_point_field_goals_made", "three_point_field_goals_attempted",
                  "field_goals_made", "field_goals_attempted", "free_throws_made", "free_throws_attempted", "steals", "blocks", "turnovers"]
            box = []
            for _, row in g.iterrows():
                used = row["field_goals_attempted"] + 0.44 * row["free_throws_attempted"] + row["turnovers"]
                tm_used = row["t_fga"] + 0.44 * row["t_fta"] + row["t_tov"]
                un, ud = used * row["t_min"] / 5, row["minutes"] * tm_used
                box.append([str(row["game_date"]), row["opponent_team_abbreviation"], int(row["home_away"] == "home"),
                            *[0 if pd.isna(row[c]) else int(row[c]) for c in bc],
                            0 if pd.isna(un) else round(float(un), 1), 0 if pd.isna(ud) else round(float(ud), 1),
                            self.rest.get((row["team_abbreviation"] if "team_abbreviation" in row else tm, str(row["game_id"])), None)])
                if box[-1][-1] is None:
                    box[-1][-1] = -1
            # quarter lines and shot locations go in a second file, loaded only on the player page
            gids = [str(x) for x in g["game_id"]]
            shots = [[gi, *sh] for gi, gid in enumerate(gids) for sh in shotlocs.get((pid, gid), [])]
            write(self.out, f"player/more/{pid}.json", {"q": [qlines.get((pid, gid)) for gid in gids], "shots": shots})
            log = []
            for _, row in g.iloc[::-1].head(15).iterrows():
                opp = row["opponent_team_abbreviation"]
                fga, fgm = int(row["field_goals_attempted"]), int(row["field_goals_made"])
                line = (f"{int(row['minutes'])} min · {int(row['points'])} pts · {int(row['rebounds'])} reb · {int(row['assists'])} ast · "
                        f"{fgm}-{fga} FG · {int(row['three_point_field_goals_made'])}-{int(row['three_point_field_goals_attempted'])} 3P")
                ts_g = row["points"] / (2 * (fga + 0.44 * row["free_throws_attempted"])) if fga + row["free_throws_attempted"] else None
                drk = self.r["drtg"].get(opp)
                log.append({"date": str(row["game_date"]), "opp": opp, "home": row["home_away"] == "home", "line": line, "ts": ts_g,
                            "c": [int(row["minutes"]), int(row["points"]), int(row["rebounds"]), int(row["assists"]),
                                  int(row["points"] + row["rebounds"] + row["assists"]), f"{fgm}-{fga}",
                                  f"{int(row['three_point_field_goals_made'])}-{int(row['three_point_field_goals_attempted'])}",
                                  int(row["steals"]), int(row["blocks"]), int(row["turnovers"])],
                            "oppDefRank": drk, "oppTier": opp_tier(drk), "ot": len(qlines.get((pid, str(row["game_id"]))) or []) > 4})
            zp = self.zp[self.zp["pid"] == pid].set_index("zone")
            ztot = zp["n"].sum() if len(zp) else 0
            zones = [{"zone": z, "label": lab, "n": int(zp.at[z, "n"]) if z in zp.index else 0,
                      "share": (zp.at[z, "n"] / ztot) if z in zp.index and ztot else 0,
                      "fg": (zp.at[z, "m"] / zp.at[z, "n"]) if z in zp.index and zp.at[z, "n"] else None,
                      "pps": (zp.at[z, "p"] / zp.at[z, "n"]) if z in zp.index and zp.at[z, "n"] else None,
                      "lgFg": float(self.lz.at[z, "mean"]), "lgShare": float(self.lz.at[z, "share"]),
                      "lgPps": round(float(self.lz.at[z, "pps"]), 4)} for z, lab in M.ZONES]
            nx = None
            if tm in nxt:
                opp, home, gid, date = nxt[tm]
                rows = [{"label": f"{opp} defensive rating", "rank": self.r.at[opp, "drtg"], "val": nfmt("drtg", self.t.at[opp, "drtg"])}]
                mz = self.main_zone(pid)
                if mz:
                    dz = self.z[(self.z["team"] == opp) & (self.z["zone"] == mz[0])]
                    if len(dz):
                        rows.append({"label": f"{opp} pts/shot allowed {ZONE_TXT[mz[0]]} (his top zone, {mz[1] * 100:.0f}% of shots)",
                                     "rank": dz["d_rank"].iloc[0], "val": f"{dz['d_pps'].iloc[0]:.2f}"})
                        dsr = dz["d_share_rank"].iloc[0]
                        rows.append({"label": f"{opp} share of opponent shots allowed {ZONE_TXT[mz[0]]}",
                                     "rank": dsr, "val": f"{dz['d_share'].iloc[0] * 100:.0f}%", "tier": "role", "rankTxt": f"{ordinal(dsr)} most"})
                rows.append({"label": f"{opp} pace", "rank": self.pace_rank[opp], "val": f"{self.pace[opp]:.1f}", "style": True})
                for x in rows:
                    x.setdefault("tier", "role" if x.get("style") else opp_tier(x["rank"]))
                    x.setdefault("rankTxt", ordinal(x["rank"]))
                nx = {"opp": opp, "home": home, "game_id": gid, "date": date, "rest": self.rest_txt(tm, gid), "rows": rows}
            obj = {"id": pid, "name": r["name"], "pos": r["pos"], "team": tm, "teamName": self.names.get(tm), "games": int(r["games"]),
                   "qualified": bool(r["qualified"]), "nQualified": r.get("n_qualified"), "minSample": f"{P.MIN_MINUTES} minutes and {P.MIN_GAMES} games",
                   "seriesMetrics": [{"id": m, "label": BY_ID[m].label, "unit": BY_ID[m].unit, "polarity": BY_ID[m].polarity} for m in P.SERIES_METRICS],
                   "weeks": games, "season": {m: r[m] for m in P.SERIES_METRICS}, "teamGames": len(team_games.get(tm, [])),
                   "percentiles": pct, "change": change, "missed": self.missed.get(pid, 0),
                   "recentMin": float(g.tail(5)["minutes"].mean()) if len(g) else None,
                   "attempts": {"fg3": int(r["fg3a"]), "ft": int(r["fta"]), "rim_fg": int(r["rim_n"]) if not pd.isna(r["rim_n"]) else 0}, "log": log, "box": box, "zones": zones, "next": nx, "through": self.through,
                   # current defensive-rating ranks (1 = best), for the Stat lines opponent filter
                   "oppRanks": {k: int(v) for k, v in self.r["drtg"].items() if not pd.isna(v)}}
            write(self.out, f"player/{pid}.json", obj)
            index.append({"id": pid, "name": r["name"], "pos": r["pos"], "team": tm, "vol": float(r["minutes"])})
            if r["qualified"]:
                table.setdefault(r["pos"], []).append({
                    "id": pid, "name": r["name"], "team": tm,
                    "v": {m: r[m] for m in self.TABLE_COLS[r["pos"]]},
                    "p": {m: (None if pd.isna(r.get(f"pct_{m}")) else r.get(f"pct_{m}")) for m in self.TABLE_COLS[r["pos"]]},
                    "vol": float(r["minutes"]), "notable": [c["label"] for c in change if c["notable"]]})
        for pos, rows in table.items():
            cols = [{"id": m, "label": BY_ID[m].label, "unit": BY_ID[m].unit, "polarity": BY_ID[m].polarity} for m in self.TABLE_COLS[pos]]
            write(self.out, f"players/{pos}.json", {"pos": pos, "cols": cols, "minSample": f"{P.MIN_MINUTES} minutes and {P.MIN_GAMES} games",
                                                     "rows": sorted(rows, key=lambda x: -x["vol"])})
        index.sort(key=lambda x: -x["vol"])
        return index

    def bench(self) -> dict:
        """League benchmarks computed from this season: team averages and the qualified-player median."""
        b = {}
        lg = M.ratios(self.box.assign())
        for m in ["ortg", "efg", "tov", "orb", "ftr", "three_rate", "rim_rate", "mid_rate", "ast_rate"]:
            b[m] = f"League average this season: {nfmt(m, lg[m])}."
        b["drtg"] = b["ortg"]
        b["pace"] = f"League average this season: {self.pace.mean():.1f}."
        q = self.ps[self.ps["qualified"]]
        for m in ["usg", "ts", "fg3", "ft", "ast_pct", "tov_pct", "orb_pct", "drb_pct", "stl_pct", "blk_pct", "rim_fg", "fg3a36", "mpg"]:
            if m in q:
                b[m] = f"Median qualified player this season: {nfmt(m, q[m].median())}."
        return b

    def run(self):
        import shutil
        for sub in ("day", "game", "player", "team"):  # drop views from earlier builds (past days, traded players)
            shutil.rmtree(self.out / sub, ignore_errors=True)
        self.layers()
        days = self.build_days()
        self.build_teams()
        idx = self.build_players()
        write(self.out, "search.json", {"players": idx, "teams": [{"id": t, "name": n} for t, n in sorted(self.names.items())]})
        write(self.out, "meta.json", {
            "league": "nba", "season": f"{self.season - 1}–{str(self.season)[2:]}", "through": self.through, "today": str(self.today),
            "days": days, "generatedAt": datetime.now(timezone.utc).isoformat(timespec="minutes"),
            "metrics": as_json(self.bench()), "hca": round(self.hca, 1), "ratingSd": round(self.sd, 1),
            "garbage": "4th quarter or OT: margin 25+ with 9+ min left, 20+ with 6–9, 15+ with 3–6, 10+ under 3. Sticky once reached.", "teams": self.names, "short": self.short, "records": self.records, "nTeams": N,
            "games": int(self.box["game_id"].nunique()),
        })
        return self


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--season", type=int, default=2027, help="year the season ends (2026–27 -> 2027)")
    ap.add_argument("--out", type=Path, default=Path(__file__).resolve().parents[3] / "app" / "public" / "data" / "nba")
    ap.add_argument("--cache", type=Path, default=Path(__file__).resolve().parents[2] / ".raw" / "nba")
    ap.add_argument("--today", type=str, default=None, help="override today's date (YYYY-MM-DD), for tests")
    a = ap.parse_args()
    today = datetime.strptime(a.today, "%Y-%m-%d").date() if a.today else None
    Builder(a.season, a.out, a.cache, today).run()
    print(f"wrote NBA views to {a.out}")


if __name__ == "__main__":
    main()
