"""Build per-screen JSON views for the app.

Usage: python -m stathound.build --season 2026 --out ../app/public/data
"""
from __future__ import annotations

import argparse
import json
import math
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

from . import players as P
from . import splits as S
from . import team_metrics as T
from .ingest import fetch
from .registry import BY_ID, as_json
from .teams import TEAM_NAMES
from .util import clean, fmt, ordinal, signed

CAT_LABEL = {
    "epa_play": "EPA / play", "pass_epa": "Pass EPA / dropback", "rush_epa": "Rush EPA / carry",
    "success": "Success rate", "explosive": "Explosive play rate", "sack_rate": "Sack rate",
    "qb_hit_rate": "QB-hit rate", "third_down": "3rd-down conversion", "rz_td": "Red-zone TD rate",
    "turnover_rate": "Turnover rate",
}
GAP_PHRASE = {
    "epa_play": ("{o} offense", "{d} defense"), "pass_epa": ("{o} passing", "{d} pass D"),
    "rush_epa": ("{o} rushing", "{d} run D"), "success": ("{o} success rate", "{d} success allowed"),
    "explosive": ("{o} explosives", "{d} explosives allowed"), "sack_rate": ("{o} protection", "{d} pass rush"),
    "third_down": ("{o} 3rd downs", "{d} 3rd-down D"), "rz_td": ("{o} red zone", "{d} red-zone D"),
    "qb_hit_rate": ("{o} protection", "{d} QB hits"), "turnover_rate": ("{o} ball security", "{d} takeaways"),
}
DEPTH_TXT = {"behind": "behind the line", "short": "short (0–9 yds)", "mid": "intermediate (10–19 yds)", "deep": "deep (20+ yds)"}
DIR_TXT = {"left": "to the left", "middle": "over the middle", "right": "to the right", "all": ""}
GAP_TXT = {"left_end": "outside left", "left_in": "inside left", "middle": "up the middle", "right_in": "inside right", "right_end": "outside right"}
BANNED = ["will ", "should", "exploit", "advantage", "lock", "smash", "expect"]


def write(out: Path, rel: str, obj) -> None:
    p = out / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(clean(obj), separators=(",", ":"), ensure_ascii=False))


def tier(rank_v) -> str:
    if rank_v is None or (isinstance(rank_v, float) and math.isnan(rank_v)):
        return "mid"
    return "good" if rank_v <= 10 else "bad" if rank_v >= 23 else "mid"


def pct_tier(p, polarity) -> str:
    if polarity == "style" and not (p is None or (isinstance(p, float) and math.isnan(p))):
        return "style"
    if polarity == "role" or p is None or (isinstance(p, float) and math.isnan(p)):
        return "role"
    return "good" if p >= 60 else "bad" if p <= 40 else "mid"


LOG_COLS = {"QB": ["Att", "Yds", "TD", "INT"], "RB": ["Car", "Yds", "Tgt", "RecYd"], "WR": ["Tgt", "Rec", "Yds", "TD"], "TE": ["Tgt", "Rec", "Yds", "TD"]}

class Builder:
    def __init__(self, season: int, out: Path, cache: Path):
        self.season, self.out = season, out
        paths = fetch(season, cache)
        pbp = pd.read_parquet(paths["pbp"])
        self.sched = pd.read_csv(paths["schedules"], low_memory=False)
        self.sched = self.sched[(self.sched["season"] == season) & (self.sched["game_type"] == "REG")]
        self.snaps = pd.read_parquet(paths["snaps"]) if "snaps" in paths else None
        self.inj = pd.read_parquet(paths["injuries"]) if "injuries" in paths else None
        self.roster = pd.read_parquet(paths["roster"])
        d = T.prepare(pbp)
        self.pbp, self.plays, self.eff, self.drives = d["pbp"], d["plays"], d["eff"], d["drives"]
        self.through_week = int(self.plays["week"].max())
        # upcoming = earliest week with any unplayed game (a Thursday game must not end the week early)
        unplayed = self.sched[self.sched["result"].isna()]
        self.upcoming_week = int(unplayed["week"].min()) if len(unplayed) else None
        done = self.sched[self.sched["week"] <= self.through_week]
        complete = [int(w) for w, g in done.groupby("week") if g["result"].notna().all()]
        self.complete_week = max(complete) if complete else 0
        extra = self.through_week - self.complete_week
        self.through_label = (f"Week {self.complete_week}" if extra <= 0 else
                              f"Week {self.complete_week} + {int(done[(done.week == self.through_week) & done.result.notna()].shape[0])} "
                              f"game{'s' if done[(done.week == self.through_week) & done.result.notna()].shape[0] != 1 else ''} of Week {self.through_week}")

    # ---------- team layer ----------
    def team_layer(self):
        self.off = T.unit_table(self.eff, self.drives, "off")
        self.de = T.unit_table(self.eff, self.drives, "def")
        self.ro, self.rd = T.rank_units(self.off, self.de)
        lastg = T.last_n_games(self.plays, 4)
        e_o, d_o = T.filter_last(self.eff, self.drives, lastg, "off")
        e_d, d_d = T.filter_last(self.eff, self.drives, lastg, "def")
        self.off4, self.de4 = T.unit_table(e_o, d_o, "off"), T.unit_table(e_d, d_d, "def")
        self.ro4, self.rd4 = T.rank_units(self.off4, self.de4)
        self.adj = T.schedule_adjust(self.eff)
        self.style = T.style_table(self.plays, self.pbp)
        self.grid = T.proe_grid(self.plays)
        self.zones = T.pass_zones(self.eff)
        self.gaps = T.run_gaps(self.eff)
        self.deep = T.deep_defense(self.eff)
        pos = self.roster.drop_duplicates("gsis_id", keep="last").set_index("gsis_id")["position"]
        self.vspos = T.vs_position(self.eff, pos)
        self.trend_off, self.trend_def = T.weekly_trend(self.eff, self.plays)
        self.records = self._records()

    def _records(self) -> dict[str, str]:
        played = self.sched[self.sched["result"].notna()]
        rec = {}
        for t in TEAM_NAMES:
            w = l = ti = 0
            for _, g in played[(played["home_team"] == t) | (played["away_team"] == t)].iterrows():
                margin = g["result"] if g["home_team"] == t else -g["result"]
                w, l, ti = w + (margin > 0), l + (margin < 0), ti + (margin == 0)
            rec[t] = f"{w}–{l}" + (f"–{ti}" if ti else "")
        return rec

    def rank_rows(self, o: str, d: str) -> list[dict]:
        rows = []
        for m in T.EFF_METRICS:
            r = {"id": m, "label": CAT_LABEL[m],
                 "o": self.ro.at[o, m], "d": self.rd.at[d, m],
                 "oVal": fmt(m, self.off.at[o, m]), "dVal": fmt(m, self.de.at[d, m]),
                 "o4": self.ro4[m].get(o), "d4": self.rd4[m].get(d)}
            if m in T.ADJ_METRICS:
                r["oAdj"], r["dAdj"] = self.adj[m]["off_rank"].get(o), self.adj[m]["def_rank"].get(d)
            rows.append(r)
        return rows

    def facts(self, o: str, d: str) -> list[dict]:
        cands = []
        z = self.zones
        oz = z[(z["team"] == o) & z["share"].notna()]
        dz = z[z["team"] == d].set_index(["depth", "dir"])
        for _, r in oz.iterrows():
            key = (r["depth"], r["dir"])
            if key not in dz.index or r["share"] < 0.07:
                continue
            dr = dz.loc[key, "def_rank"]
            if dr >= 24:
                cands.append((r["share"] * dr / 32,
                              f"{o} throws {(DEPTH_TXT[r['depth']] + ' ' + DIR_TXT[r['dir']]).strip()} on {r['share']*100:.0f}% of attempts. "
                              f"{d} allows {fmt('epa', dz.loc[key, 'epa_allowed'])} EPA per attempt there ({ordinal(dr)} of 32).", "pass_zone"))
        g = self.gaps
        og = g[(g["team"] == o) & g["share"].notna()]
        dg = g[g["team"] == d].set_index("gap")
        for _, r in og.iterrows():
            if r["gap"] not in dg.index or r["share"] < 0.12:
                continue
            dr = dg.loc[r["gap"], "def_rank"]
            if dr >= 24:
                cands.append((r["share"] * dr / 32 * 0.9,
                              f"{o} runs {GAP_TXT[r['gap']]} on {r['share']*100:.0f}% of carries. "
                              f"{d} allows {fmt('epa', dg.loc[r['gap'], 'epa_allowed'])} EPA per carry there ({ordinal(dr)} of 32).", "run_gap"))
        deep_r = self.style["deep_rate"].rank(ascending=False, method="min")
        if o in deep_r and d in self.deep.index and deep_r[o] <= 10 and self.deep.at[d, "rank"] >= 22:
            cands.append((0.5, f"{o} throws deep (20+ air yards) on {self.style.at[o, 'deep_rate']*100:.1f}% of attempts "
                               f"({ordinal(deep_r[o])} most). {d} allows {fmt('epa', self.deep.at[d, 'epa_allowed'])} EPA per deep attempt "
                               f"({ordinal(self.deep.at[d, 'rank'])} of 32).", "deep"))
        for m in T.EFF_METRICS:
            orank, drank = self.ro.at[o, m], self.rd.at[d, m]
            gap = drank - orank
            if gap >= 12:
                cands.append((gap / 31 * 0.8, f"{o} ranks {ordinal(orank)} in {CAT_LABEL[m]}. "
                                              f"{d} ranks {ordinal(drank)} defending it.", "rank_gap"))
        cands.sort(key=lambda c: -c[0])
        seen, out = set(), []
        for score, text, kind in cands:
            if kind in seen and kind == "rank_gap":
                continue
            seen.add(kind)
            out.append({"text": text, "kind": kind})
            if len(out) == 2:
                break
        if not out:
            rows = [(self.rd.at[d, m] - self.ro.at[o, m], m) for m in T.EFF_METRICS]
            gap, m = max(rows)
            out.append({"text": f"No large mismatches. The biggest gap is {CAT_LABEL[m]}: {o} ranks "
                                f"{ordinal(self.ro.at[o, m])}, {d} ranks {ordinal(self.rd.at[d, m])} defending it.", "kind": "none"})
        for f in out:
            low = f["text"].lower()
            assert not any(b in low for b in BANNED), f["text"]
        return out

    def zone_grid(self, o: str, d: str, mode: str = "matchup") -> list[dict]:
        """mode: matchup (defense d's EPA allowed, offense o's share), offense (o's own EPA + share),
        defense (d's EPA allowed + share of opponents' attempts)."""
        z = self.zones
        out = []
        for dep, lab in T.DEPTHS[::-1]:
            for dr in T.dirs_for(dep):
                dd = z[(z["team"] == d) & (z["depth"] == dep) & (z["dir"] == dr)]
                oo = z[(z["team"] == o) & (z["depth"] == dep) & (z["dir"] == dr)]
                if mode == "offense":
                    src, e, rk, n = oo, "off_epa", "off_rank", "n_off"
                else:
                    src, e, rk, n = dd, "epa_allowed", "def_rank", "n_def"
                share = (dd["def_share"] if mode == "defense" else oo["share"])
                out.append({"depth": dep, "depthLabel": lab, "dir": dr,
                            "epa": src[e].iloc[0] if len(src) else None,
                            "rank": src[rk].iloc[0] if len(src) else None,
                            "n": src[n].iloc[0] if len(src) else 0,
                            "share": share.iloc[0] if len(share) else 0})
        return out

    def gap_strip(self, o: str, d: str, mode: str = "matchup") -> list[dict]:
        g = self.gaps
        out = []
        for gid, lab in T.GAPS:
            dd = g[(g["team"] == d) & (g["gap"] == gid)]
            oo = g[(g["team"] == o) & (g["gap"] == gid)]
            src, e, rk = (oo, "off_epa", "off_rank") if mode == "offense" else (dd, "epa_allowed", "def_rank")
            share = dd["def_share"] if mode == "defense" else oo["share"]
            nn = "n_off" if mode == "offense" else "n_def"
            out.append({"gap": gid, "label": lab, "epa": src[e].iloc[0] if len(src) else None,
                        "n": int(src[nn].iloc[0]) if len(src) and not pd.isna(src[nn].iloc[0]) else 0,
                        "rank": src[rk].iloc[0] if len(src) else None,
                        "share": share.iloc[0] if len(share) else 0})
        return out

    # ---------- player layer ----------
    def player_layer(self):
        self.pg, self.playlevel = P.player_frames(self.plays, self.roster, self.snaps)
        self.ps = P.season_table(self.pg)

    def opp_context(self, position: str, opp: str) -> tuple:
        """(rank, text) for how `opp` defends this position. Rank 1 = stingiest; text includes value vs league."""
        if position in ("WR", "TE"):
            v = self.vspos[(self.vspos["team"] == opp) & (self.vspos["rpos"] == position)]
            if not len(v):
                return None, f"{opp} vs {position}s: no data"
            lg = self.vspos[self.vspos["rpos"] == position]["epa_allowed"].mean()
            r = v["rank"].iloc[0]
            return r, (f"{opp} allows {fmt('epa', v['epa_allowed'].iloc[0])} EPA/target to {position}s "
                       f"(league avg {fmt('epa', lg)}) · {ordinal(r)} of 32")
        col, what = ("rush_epa", "EPA/carry") if position == "RB" else ("pass_epa", "EPA/dropback")
        r = self.rd.at[opp, col]
        return r, (f"{opp} {'run' if position == 'RB' else 'pass'} D allows {fmt('epa', self.de.at[opp, col])} {what} "
                   f"(league avg {fmt('epa', self.de[col].mean())}) · {ordinal(r)} of 32")

    def opp_rank_for(self, position: str, opp: str):
        return self.opp_context(position, opp)

    KEY_METRIC = {"WR": "epa_target", "TE": "epa_target", "RB": "epa_carry", "QB": "epa_db"}
    ROLE_METRIC = {"WR": "target_share", "TE": "target_share", "RB": "rush_share", "QB": None}

    def player_card(self, c, d: str) -> dict | None:
        km, rm = self.KEY_METRIC[c.position], self.ROLE_METRIC[c.position]
        pct = getattr(c, f"pct_{km}", float("nan"))
        orank, otext = self.opp_context(c.position, d)
        if orank is None or pct is None or (isinstance(pct, float) and math.isnan(pct)):
            return None
        role = f"{BY_ID[rm].label} {fmt(rm, getattr(c, rm))} · " if rm else ""
        return {"id": c.Index, "name": c.name, "pos": c.position, "team": c.team,
                "stat": f"{role}{BY_ID[km].label} {fmt(km, getattr(c, km))} ({ordinal(pct)} pct among {c.position}s)",
                "pct": pct, "pctTier": pct_tier(pct, "higher"),
                "opp": otext, "oppRank": orank, "oppTier": tier(33 - orank),
                "score": pct / 100 + (orank - 1) / 31}

    def watch_list(self, o: str, d: str) -> list[dict]:
        """Top-usage players for offense o, each with efficiency percentile and how d defends the position."""
        t = self.ps[(self.ps["team"] == o) & self.ps["qualified"]]
        out = []
        for posn, n in (("QB", 1), ("WR", 2), ("TE", 1), ("RB", 1)):
            sort_col = {"QB": "dropbacks", "WR": "targets", "TE": "targets", "RB": "carries"}[posn]
            for c in t[t["position"] == posn].sort_values(sort_col, ascending=False).head(n).itertuples():
                card = self.player_card(c, d)
                if card:
                    out.append(card)
        out.sort(key=lambda r: -r["score"])
        return out[:3]

    def featured(self, games: list[tuple[str, str, str]]) -> list[dict]:
        """Efficient players (≥60th pct in their efficiency stat) facing a bottom-third defense at their position.
        At most one per team so a single lopsided game can't fill the list."""
        cands = []
        for gid, o, d in games:
            t = self.ps[(self.ps["team"] == o) & self.ps["qualified"]]
            for c in t.itertuples():
                if c.position not in self.KEY_METRIC:
                    continue
                card = self.player_card(c, d)
                role = self.ROLE_METRIC[c.position]
                big_role = role is None or getattr(c, role) >= {"WR": 0.15, "TE": 0.12, "RB": 0.40}[c.position]
                if card and big_role and card["pct"] >= 60 and card["oppRank"] >= 22:
                    cands.append({**card, "game_id": gid, "oppTeam": d})
        cands.sort(key=lambda r: -r["score"])
        out, seen = [], set()
        for c in cands:
            if c["team"] in seen:
                continue
            seen.add(c["team"])
            out.append(c)
            if len(out) == 5:
                break
        return out

    PRACTICE = {"Did Not Participate In Practice": "Did not practice", "Limited Participation in Practice": "Limited practice"}

    def injuries_for(self, team: str, week: int) -> list[dict]:
        """Game status (Out/Doubtful/Questionable) once posted; before that, practice participation."""
        if self.inj is None:
            return []
        i = self.inj[(self.inj["team"] == team) & (self.inj["week"] == week)]
        out = []
        order = {"Out": 0, "Doubtful": 1, "Questionable": 2, "Did not practice": 3, "Limited practice": 4}
        for r in i.itertuples():
            st = r.report_status if isinstance(r.report_status, str) and r.report_status in order else self.PRACTICE.get(r.practice_status)
            if not st:
                continue
            inj = r.report_primary_injury if isinstance(r.report_primary_injury, str) else (
                r.practice_primary_injury if isinstance(r.practice_primary_injury, str) else "")
            out.append({"name": r.full_name, "pos": r.position, "status": st, "injury": inj, "o": order[st]})
        out.sort(key=lambda x: x["o"])
        return [{k: v for k, v in x.items() if k != "o"} for x in out]

    # ---------- views ----------
    def line_text(self, g) -> str | None:
        if pd.isna(g["spread_line"]):
            return None
        s = float(g["spread_line"])
        fav, pts = (g["home_team"], s) if s > 0 else (g["away_team"], -s)
        txt = "Pick'em" if s == 0 else f"{fav} −{pts:g}"
        if not pd.isna(g["total_line"]):
            txt += f" · total {float(g['total_line']):g}"
        return txt

    def side(self, o: str, d: str, week: int) -> dict:
        sos_o = self.adj["epa_play"]["sos_off_rank"].get(o)
        sos_d = self.adj["epa_play"]["sos_def_rank"].get(d)
        o_now, o_4 = self.ro.at[o, "epa_play"], self.ro4["epa_play"].get(o)
        d_now, d_4 = self.rd.at[d, "epa_play"], self.rd4["epa_play"].get(d)
        return {
            "off": o, "def": d, "rows": self.rank_rows(o, d), "facts": self.facts(o, d),
            "zones": self.zone_grid(o, d), "gaps": self.gap_strip(o, d), "players": self.watch_list(o, d),
            "trend": f"Last 4 games: {o} offense ranks {ordinal(o_4)} in EPA/play (season: {ordinal(o_now)}). "
                     f"{d} defense ranks {ordinal(d_4)} (season: {ordinal(d_now)}).",
            "sos": f"{o} offense has faced the {ordinal(sos_o)}-toughest set of defenses. "
                   f"{d} defense has faced the {ordinal(sos_d)}-toughest set of offenses."
                   + (f" {d}'s raw ranks may flatter it." if sos_d and sos_d >= 24 else "")
                   + (f" {d}'s raw ranks may undersell it." if sos_d and sos_d <= 8 else ""),
            **self.edge(o, d),
        }

    def edge(self, o: str, d: str) -> dict:
        """Schedule-adjusted EPA/play edge for offense o vs defense d, in EPA units.
        edge > 0: o's offense is better than average by more than d's defense is (or d's D is bad)."""
        a = self.adj["epa_play"]
        lg = a["off"].mean()
        oa, da = a["off"].get(o), a["def"].get(d)
        return {"mismatch": float((oa - lg) + (da - lg)),
                "clash": float(min(oa - lg, lg - da)),  # > 0 only when both units are above average
                "oAdjRank": a["off_rank"].get(o), "dAdjRank": a["def_rank"].get(d),
                "oAdj": fmt("epa", oa - lg), "dAdj": fmt("epa", da - lg)}

    def biggest_gap(self, a: str, h: str) -> dict:
        best = None
        for o, d in ((a, h), (h, a)):
            for m in ["epa_play", "pass_epa", "rush_epa", "explosive", "third_down", "rz_td", "sack_rate"]:
                gap = self.rd.at[d, m] - self.ro.at[o, m]
                if best is None or gap > best["gap"]:
                    lo, ld = GAP_PHRASE[m]
                    best = {"gap": gap, "label": f"{lo.format(o=o)} vs {ld.format(d=d)}",
                            "oRank": self.ro.at[o, m], "dRank": self.rd.at[d, m], "metric": m}
        return best

    def build_weeks(self) -> list[int]:
        weeks = sorted(int(w) for w in self.sched[self.sched["week"] >= (self.upcoming_week or 99)]["week"].unique())
        all_watch = {}
        for wk in weeks:
            games = []
            for _, g in self.sched[self.sched["week"] == wk].sort_values(["gameday", "gametime"]).iterrows():
                a, h = g["away_team"], g["home_team"]
                if a not in self.ro.index or h not in self.ro.index:
                    continue
                sa, sh = self.side(a, h, wk), self.side(h, a, wk)
                mm = {"game_id": g["game_id"], "week": wk, "away": a, "home": h,
                      "awayName": TEAM_NAMES.get(a, a), "homeName": TEAM_NAMES.get(h, h),
                      "awayRecord": self.records.get(a), "homeRecord": self.records.get(h),
                      "gameday": g["gameday"], "gametime": g["gametime"], "weekday": g["weekday"],
                      "line": self.line_text(g), "sides": [sa, sh],
                      "injuries": {a: self.injuries_for(a, wk), h: self.injuries_for(h, wk)},
                      "throughWeek": self.through_week}
                write(self.out, f"matchup/{g['game_id']}.json", mm)
                bg = self.biggest_gap(a, h)
                final = None
                if not pd.isna(g.get("result")):
                    final = f"{a} {int(g['away_score'])}–{int(g['home_score'])} {h}"
                games.append({"game_id": g["game_id"], "away": a, "home": h, "awayRecord": self.records.get(a),
                              "homeRecord": self.records.get(h), "gameday": g["gameday"], "gametime": g["gametime"],
                              "weekday": g["weekday"], "line": self.line_text(g), "gap": bg,
                              "mismatch": max(sa["mismatch"], sh["mismatch"]),
                              "mismatchSide": a if sa["mismatch"] >= sh["mismatch"] else h, "final": final,
                              "edges": [{"off": x["off"], "def": x["def"], "o": x["oAdjRank"], "d": x["dAdjRank"],
                                         "oVal": x["oAdj"], "dVal": x["dAdj"], "edge": x["mismatch"]} for x in (sa, sh)],
                              "clash": max(sa["clash"], sh["clash"])})
                if wk == self.upcoming_week and not final:
                    all_watch[g["game_id"]] = [(g["game_id"], a, h), (g["game_id"], h, a)]
            if not games:
                continue
            open_games = [x for x in games if not x["final"]] or games
            top = sorted(open_games, key=lambda x: -x["mismatch"])[:3]
            spotlight = [{"game_id": x["game_id"], "kind": "mismatch"} for x in top]
            clash = max(open_games, key=lambda x: x["clash"])
            if clash["clash"] > 0 and clash["game_id"] not in {x["game_id"] for x in top}:
                spotlight.append({"game_id": clash["game_id"], "kind": "clash"})
            featured = self.featured([p for v in all_watch.values() for p in v]) if wk == self.upcoming_week else []
            write(self.out, f"week/{wk}.json", {"week": wk, "throughWeek": self.through_week, "pinned": top[0]["game_id"],
                                                "spotlight": spotlight, "games": games, "featured": featured})
        return weeks

    def build_teams(self):
        st = self.style
        style_rank = {c: st[c].rank(ascending=False, method="min") for c in ["proe", "early_pass", "shotgun", "go_rate", "adot", "opp_adot", "opp_early_pass", "deep_rate"]}
        style_rank["pace"] = st["pace"].rank(ascending=True, method="min")
        for t in self.ro.index:
            ENDS = {"proe": ("Run-heavy", "Pass-heavy"), "pace": ("Slow", "Fast"), "go_rate": ("Rarely", "Often"), "adot": ("Short", "Deep"),
                    "opp_adot": ("Short", "Deep"), "opp_early_pass": ("Run faced", "Pass faced")}

            def chip(cid, label, val_txt, rnk, word):
                # rank 1 = "most <word>"; pos 0..1 runs from least to most for the style slider
                return {"id": cid, "title": label, "sub": f"{val_txt} · {ordinal(rnk)} {word}", "val": val_txt,
                        "rank": int(rnk), "pos": round(1 - (rnk - 1) / 31, 3), "lo": ENDS[cid][0], "hi": ENDS[cid][1]}
            proe = st.at[t, "proe"]
            off_chips = [
                chip("proe", "Pass-leaning" if proe > 0.01 else "Run-leaning" if proe < -0.01 else "Balanced",
                     f"PROE {proe*100:+.1f}%", style_rank["proe"][t], "most pass-heavy"),
                chip("pace", "Up-tempo" if style_rank["pace"][t] <= 10 else "Deliberate" if style_rank["pace"][t] >= 23 else "Average pace",
                     f"{st.at[t, 'pace']:.1f} s/play", style_rank["pace"][t], "fastest"),
                chip("go_rate", "Goes for it on 4th & short" if style_rank["go_rate"][t] <= 10 else "Conservative on 4th & short" if style_rank["go_rate"][t] >= 23 else "Middle-of-pack on 4th",
                     f"{st.at[t, 'go_rate']*100:.0f}% go rate (n={int(st.at[t, 'go_n'])})", style_rank["go_rate"][t], "most often"),
                chip("adot", "Pushes it downfield" if style_rank["adot"][t] <= 10 else "Short passing game" if style_rank["adot"][t] >= 23 else "Mid-depth passing",
                     f"aDOT {st.at[t, 'adot']:.1f}", style_rank["adot"][t], "deepest"),
            ]
            def_chips = [
                chip("opp_adot", "Keeps passes short" if style_rank["opp_adot"][t] >= 23 else "Gives up depth" if style_rank["opp_adot"][t] <= 10 else "Average depth allowed",
                     f"Opp. aDOT {st.at[t, 'opp_adot']:.1f}", style_rank["opp_adot"][t], "deepest allowed"),
                chip("opp_early_pass", "Opponents pass on it" if style_rank["opp_early_pass"][t] <= 10 else "Opponents run on it" if style_rank["opp_early_pass"][t] >= 23 else "Balanced attack faced",
                     f"Opp. early-down pass rate {st.at[t, 'opp_early_pass']*100:.0f}%", style_rank["opp_early_pass"][t], "most passes faced"),
            ]

            def eff_cards(side):
                ids = ["epa_play", "success", "explosive", "rz_td"] if side == "off" else ["epa_play", "success", "sack_rate", "rz_td"]
                tab, rk = (self.off, self.ro) if side == "off" else (self.de, self.rd)
                return [{"id": m, "label": CAT_LABEL[m] + ("" if side == "off" else " allowed" if m != "sack_rate" else ""),
                         "val": fmt(m, tab.at[t, m]), "rank": rk.at[t, m], "tier": tier(rk.at[t, m])} for m in ids]
            grid = self.grid[self.grid["posteam"] == t]
            proe_cells = [{"down": int(r.down), "dist": str(r.dist), "v": (r.mean / 100) if r.size else None, "n": int(r.size)}
                          for r in grid.itertuples()]
            tr_o = self.trend_off[self.trend_off["posteam"] == t].sort_values("week")
            tr_d = self.trend_def[self.trend_def["defteam"] == t].sort_values("week")
            lg_o = self.plays[self.plays["neutral"] & self.plays["down"].isin([1, 2])]["pass"].mean()
            lg_d = self.eff["epa"].mean()
            sched = []
            for _, g in self.sched[(self.sched["home_team"] == t) | (self.sched["away_team"] == t)].sort_values("week").iterrows():
                home = g["home_team"] == t
                opp = g["away_team"] if home else g["home_team"]
                res = None
                if not pd.isna(g["result"]):
                    ts, os_ = (g["home_score"], g["away_score"]) if home else (g["away_score"], g["home_score"])
                    res = f"{'W' if ts > os_ else 'L' if ts < os_ else 'T'} {int(ts)}–{int(os_)}"
                sched.append({"week": int(g["week"]), "opp": opp, "home": bool(home), "result": res, "game_id": g["game_id"],
                              "oppOffRank": self.ro["epa_play"].get(opp), "oppDefRank": self.rd["epa_play"].get(opp)})
            obj = {
                "team": t, "name": TEAM_NAMES.get(t, t), "record": self.records.get(t), "throughWeek": self.through_week,
                "offense": {"chips": off_chips, "eff": eff_cards("off"), "proe": proe_cells,
                            "trend": {"title": "Early-down pass rate, week by week", "sub": "Close games only (win probability 20–80%). Up = passing more.",
                                      "points": [{"week": int(r.week), "v": r.v} for r in tr_o.itertuples()], "league": lg_o, "unit": "pct", "invert": False},
                            "zones": self.zone_grid(t, t, "offense"), "gaps": self.gap_strip(t, t, "offense"), "sos": self.adj["epa_play"]["sos_off_rank"].get(t),
                            "adjRank": self.adj["epa_play"]["off_rank"].get(t), "last4Rank": self.ro4["epa_play"].get(t)},
                "defense": {"chips": def_chips, "eff": eff_cards("def"), "zones": self.zone_grid(t, t, "defense"), "gaps": self.gap_strip(t, t, "defense"),
                            "trend": {"title": "EPA allowed per play, week by week", "sub": "Plotted so up = better defense (allowing less).",
                                      "points": [{"week": int(r.week), "v": r.v} for r in tr_d.itertuples()], "league": lg_d, "unit": "epa", "invert": True},
                            "sos": self.adj["epa_play"]["sos_def_rank"].get(t), "adjRank": self.adj["epa_play"]["def_rank"].get(t),
                            "last4Rank": self.rd4["epa_play"].get(t)},
                "schedule": sched,
            }
            write(self.out, f"team/{t}.json", obj)
        # League table: one row per team for the Teams tab (sortable table + offense/defense scatter).
        a = self.adj["epa_play"]
        lg = a["off"].mean()
        rows = []
        for t in self.ro.index:
            rows.append({"team": t, "name": TEAM_NAMES.get(t, t), "record": self.records.get(t),
                         "offEpa": self.off.at[t, "epa_play"], "defEpa": self.de.at[t, "epa_play"],
                         "offAdj": a["off"].get(t) - lg, "defAdj": a["def"].get(t) - lg,
                         "offSucc": self.off.at[t, "success"], "defSucc": self.de.at[t, "success"],
                         "proe": st.at[t, "proe"] if t in st.index else None,
                         "rk": {"offEpa": self.ro.at[t, "epa_play"], "defEpa": self.rd.at[t, "epa_play"],
                                "offAdj": a["off_rank"].get(t), "defAdj": a["def_rank"].get(t),
                                "offSucc": self.ro.at[t, "success"], "defSucc": self.rd.at[t, "success"]}})
        write(self.out, "teams.json", {"throughWeek": self.through_week, "lgEpa": float(self.off["epa_play"].mean()), "rows": rows})

    TABLE_COLS = {"WR": ["target_share", "air_share", "epa_target"], "TE": ["target_share", "air_share", "epa_target"],
                  "RB": ["rush_share", "epa_carry", "success"], "QB": ["epa_db", "cpoe", "sack_rate"]}

    def build_players(self) -> list[dict]:
        index, table = [], {}
        nxt = {}
        if self.upcoming_week:
            for _, g in self.sched[self.sched["week"] == self.upcoming_week].iterrows():
                nxt[g["home_team"]] = (g["away_team"], True, g["game_id"], g["weekday"])
                nxt[g["away_team"]] = (g["home_team"], False, g["game_id"], g["weekday"])
            # teams on bye: their next scheduled game, flagged so the card can say so
            later = self.sched[(self.sched["week"] > self.upcoming_week) & self.sched["result"].isna()].sort_values("week")
            for _, g in later.iterrows():
                for t, o, h in ((g["home_team"], g["away_team"], True), (g["away_team"], g["home_team"], False)):
                    if t not in nxt:
                        nxt[t] = (o, h, g["game_id"], f"Week {int(g['week'])} · {g['weekday']}", True)
        qlines, pmap = S.quarter_lines(self.plays, self.pg, self.pbp), S.play_map(self.plays)
        home_of = self.plays.groupby("game_id")["home_team"].first().to_dict()
        for pid, r in self.ps.iterrows():
            posn = r["position"]
            active = (r["targets"] >= 8) or (r["carries"] >= 15) or (r["dropbacks"] >= 40)
            if not active:
                continue
            d = self.pg[self.pg["pid"] == pid].sort_values("week")
            weeks = []
            for _, gr in d.groupby("week"):
                x = P.ratios(gr)
                row = {"week": int(gr["week"].iloc[0]), "opp": gr["defteam"].iloc[0]}
                for m in P.SERIES_METRICS[posn]:
                    row[m] = x[m]
                weeks.append(row)
            box, more_q, plays_out = [], [], []
            for gi, (_, gr) in enumerate(d.iterrows()):
                sn, ts = gr.get("offense_snaps"), gr.get("team_snaps")
                row = [int(gr["week"]), gr["defteam"], int(home_of.get(gr["game_id"]) == gr["posteam"]),
                       0 if pd.isna(sn) else int(sn), 0 if pd.isna(ts) else int(ts)]
                # game totals = the quarters summed (official counts: kneel-downs and spikes included)
                for j in range(2, len(S.QCOLS)):
                    v = sum(r[j] for r in qlines[(pid, gr["game_id"])])
                    row.append(round(v, 2) if isinstance(v, float) else int(v))
                box.append(row)
                more_q.append(qlines.get((pid, gr["game_id"])))
                plays_out += [[gi, *x] for x in pmap.get((pid, gr["game_id"]), [])]
            write(self.out, f"player/more/{pid}.json", {"q": more_q, "plays": plays_out})
            pct = []
            for m in P.POS_METRICS[posn]:
                p = r.get(f"pct_{m}")
                pol = BY_ID[m].polarity if m in BY_ID else "higher"
                if m == "success":
                    pol = "higher"
                pct.append({"id": m, "label": BY_ID[m].label if m in BY_ID else "Success rate", "val": fmt(m if m in BY_ID else "pct", r[m]),
                            "pct": None if pd.isna(p) else p, "polarity": pol, "tier": pct_tier(p, pol)})
            change = P.recent_change(self.pg, pid, posn, self.playlevel)
            for c in change:
                c["label"] = BY_ID[c["metric"]].label
                c["polarity"] = BY_ID[c["metric"]].polarity
                c["now"] = fmt(c["metric"], c["last4"])
                unit = BY_ID[c["metric"]].unit
                if unit == "pct":
                    c["delta"] = f"{signed(c['diff'] * 100, 1)} pts" + (f" ± {abs(c['se']) * 200:.1f}" if not pd.isna(c["se"]) else "")
                else:
                    dg = 2 if unit == "epa" else 1
                    c["delta"] = signed(c["diff"], dg) + (f" ± {2 * c['se']:.{dg}f}" if not pd.isna(c["se"]) else "")
                c["prior"] = fmt(c["metric"], c["prior4"])
            log = []
            bw = {int(x[0]): (x, more_q[i]) for i, x in enumerate(box)}
            car_col = posn in ("WR", "TE") and sum(x[13] for x in box) >= 5
            for _, gr in d.sort_values("week", ascending=False).iterrows():
                opp, (b, qq) = gr["defteam"], bw[int(gr["week"])]
                snap = f"{round(100 * b[3] / b[4])}%" if b[4] else "–"
                if posn == "QB":
                    line = f"{b[5]} att · {b[7]} yds · {b[8]} TD · {b[9]} INT"
                    cells = [b[5], b[7], b[8], b[9], snap]
                    e = gr["epa_db"] / gr["dropbacks"] if gr["dropbacks"] else None
                    drk = self.rd["pass_epa"].get(opp)
                elif posn == "RB":
                    line = f"{b[13]} car · {b[14]} yds · {b[17]} tgt · {b[19]} rec yds"
                    cells = [b[13], b[14], b[17], b[19], snap]
                    e = gr["epa_r"] / gr["carries"] if gr["carries"] else None
                    drk = self.rd["rush_epa"].get(opp)
                else:
                    line = f"{b[17]} tgt · {b[18]} rec · {b[19]} yds" + (f" · {b[20]} TD" if b[20] else "")
                    cells = [b[17], b[18], b[19], b[20]] + ([b[13]] if car_col else []) + [snap]
                    e = gr["epa_t"] / gr["targets"] if gr["targets"] else None
                    drk = self.rd["pass_epa"].get(opp)
                log.append({"week": int(gr["week"]), "opp": opp, "line": line, "c": cells, "epa": e, "oppDefRank": drk,
                            "oppTier": tier(33 - drk) if drk else "mid", "ot": bool(qq and len(qq) > 4)})
            log_cols = LOG_COLS[posn] + (["Car"] if car_col else []) + ["Snap"]
            nx = None
            if r["team"] in nxt:
                opp, home, gid, wd, *bye = nxt[r["team"]]
                rows = []
                orank, otext = self.opp_rank_for(posn, opp)
                rows.append({"label": otext, "rank": orank})
                if posn in ("WR", "TE", "QB"):
                    rows.append({"label": f"{opp} EPA allowed on deep passes", "rank": self.deep["rank"].get(opp)})
                    rows.append({"label": f"{opp} QB-hit rate (pass rush)", "rank": self.rd.at[opp, "qb_hit_rate"]})
                else:
                    rows.append({"label": f"{opp} success rate allowed", "rank": self.rd.at[opp, "success"]})
                    v = self.vspos[(self.vspos["team"] == opp) & (self.vspos["rpos"] == "RB")]["rank"]
                    rows.append({"label": f"{opp} vs RBs as receivers", "rank": v.iloc[0] if len(v) else None})
                for x in rows:
                    x["tier"] = tier(33 - x["rank"]) if x["rank"] is not None and not pd.isna(x["rank"]) else "mid"
                    x["rankTxt"] = ordinal(x["rank"])
                nx = {"opp": opp, "home": home, "game_id": gid, "weekday": wd, "rows": rows, "bye": bool(bye)}
            unit = {"WR": "target", "TE": "target", "RB": "carry", "QB": "dropback"}[posn]
            if not hasattr(self, "lg_unit_epa"):
                ef = self.eff
                tg = ef[(ef["pass_attempt"] == 1) & ef["receiver_player_id"].notna() & (ef["sack"].fillna(0) == 0)]
                self.lg_unit_epa = {"dropback": float(ef[ef["pass"] == 1]["epa"].mean()),
                                    "carry": float(ef[ef["rush"] == 1]["epa"].mean()), "target": float(tg["epa"].mean())}
            obj = {"id": pid, "name": r["name"], "pos": posn, "team": r["team"], "teamName": TEAM_NAMES.get(r["team"]),
                   "games": int(r["games"]), "qualified": bool(r["qualified"]), "nQualified": r.get("n_qualified"),
                   "minSample": f"{P.MIN_SAMPLE[posn][1]} {P.MIN_SAMPLE[posn][0]}",
                   "seriesMetrics": [{"id": m, "label": BY_ID[m].label, "unit": BY_ID[m].unit, "polarity": BY_ID[m].polarity} for m in P.SERIES_METRICS[posn]],
                   "weeks": weeks, "season": {m: r[m] for m in P.SERIES_METRICS[posn]}, "percentiles": pct, "change": change, "log": log, "logCols": log_cols, "next": nx, "epaUnit": unit,
                   "lgEpa": round(self.lg_unit_epa[unit], 3), "throughWeek": self.through_week, "box": box,
                   # current pass- and run-defense ranks (1 = best), for the Stat lines opponent filter
                   "oppRanks": {u: {k: int(v) for k, v in self.rd[col].items() if not pd.isna(v)} for u, col in (("pass", "pass_epa"), ("rush", "rush_epa"))}}
            write(self.out, f"player/{pid}.json", obj)
            if r["qualified"]:
                table.setdefault(posn, []).append({
                    "id": pid, "name": r["name"], "team": r["team"],
                    "v": {m: r[m] for m in self.TABLE_COLS[posn]},
                    "p": {m: (None if pd.isna(r.get(f"pct_{m}")) else r.get(f"pct_{m}")) for m in self.TABLE_COLS[posn]},
                    "vol": float(r["targets"] + r["carries"] + r["dropbacks"] - r["scrambles"]),
                    "notable": [c["label"] for c in change if c["notable"]]})
            index.append({"id": pid, "name": r["name"], "pos": posn, "team": r["team"],
                          "vol": float(r["targets"] + r["carries"] + r["dropbacks"] - r["scrambles"])})
        index.sort(key=lambda x: -x["vol"])
        for posn, rows in table.items():
            cols = [{"id": m, "label": BY_ID[m].label if m in BY_ID else "Success rate",
                     "unit": BY_ID[m].unit if m in BY_ID else "pct",
                     "polarity": "higher" if m == "success" else BY_ID[m].polarity} for m in self.TABLE_COLS[posn]]
            write(self.out, f"players/{posn}.json", {"pos": posn, "cols": cols, "minSample": f"{P.MIN_SAMPLE[posn][1]} {P.MIN_SAMPLE[posn][0]}",
                                                     "rows": sorted(rows, key=lambda x: -x["vol"])})
        return index

    def run(self):
        import shutil
        for sub in ("week", "matchup", "team", "player"):
            shutil.rmtree(self.out / sub, ignore_errors=True)
        self.team_layer()
        self.player_layer()
        weeks = self.build_weeks()
        self.build_teams()
        idx = self.build_players()
        write(self.out, "search.json", {"players": idx, "teams": [{"id": t, "name": n} for t, n in TEAM_NAMES.items()]})
        write(self.out, "meta.json", {
            "season": self.season, "throughWeek": self.through_week, "throughLabel": self.through_label, "upcomingWeek": self.upcoming_week,
            "weeks": weeks, "generatedAt": datetime.now(timezone.utc).isoformat(timespec="minutes"),
            "metrics": as_json(), "teams": TEAM_NAMES, "records": self.records,
        })
        return self


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--season", type=int, default=2026)
    ap.add_argument("--out", type=Path, default=Path(__file__).resolve().parents[2] / "app" / "public" / "data")
    ap.add_argument("--cache", type=Path, default=Path(__file__).resolve().parents[1] / ".raw")
    a = ap.parse_args()
    Builder(a.season, a.out, a.cache).run()
    print(f"wrote views to {a.out}")


if __name__ == "__main__":
    main()
