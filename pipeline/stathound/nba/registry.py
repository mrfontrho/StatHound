"""NBA metric registry: one place for labels, polarity (drives color), units and definitions."""
from __future__ import annotations

from dataclasses import asdict, dataclass


@dataclass(frozen=True)
class Metric:
    id: str
    label: str
    polarity: str  # higher | lower | role | style
    unit: str      # pct | rtg | num | min
    definition: str
    benchmark: str = ""


METRICS = [
    # team efficiency (garbage time excluded)
    Metric("ortg", "Offensive rating", "higher", "rtg", "Points scored per 100 possessions. Garbage time (late, lopsided 4th quarters) excluded.", ""),
    Metric("drtg", "Defensive rating", "lower", "rtg", "Points allowed per 100 possessions. Lower is better.", ""),
    Metric("net", "Net rating", "higher", "rtg", "Offensive rating minus defensive rating: point margin per 100 possessions.", "+5 is a strong team; +10 is elite. A ±5 gap over 25 games is within normal noise."),
    Metric("efg", "Effective FG%", "higher", "pct", "Field-goal percentage with threes worth 1.5 makes: (FGM + 0.5 × 3PM) / FGA.", ""),
    Metric("tov", "Turnover rate", "lower", "pct", "Turnovers per possession.", ""),
    Metric("orb", "Offensive rebound rate", "higher", "pct", "Share of own missed shots rebounded (team rebounds excluded).", ""),
    Metric("ftr", "Free-throw rate", "higher", "pct", "Free-throw attempts per field-goal attempt.", ""),
    # style
    Metric("pace", "Pace", "style", "num", "Possessions per 48 minutes, both teams averaged.", ""),
    Metric("three_rate", "3-point attempt rate", "style", "pct", "Share of field-goal attempts that are threes.", ""),
    Metric("rim_rate", "Rim attempt rate", "style", "pct", "Share of field-goal attempts within 4 feet.", ""),
    Metric("mid_rate", "Mid-range rate", "style", "pct", "Share of field-goal attempts from 4 feet to the 3-point line.", ""),
    Metric("ast_rate", "Assisted rate", "style", "pct", "Share of made field goals that were assisted.", ""),
    # player
    Metric("mpg", "Minutes per game", "role", "min", "Average minutes in games played.", ""),
    Metric("usg", "Usage rate", "role", "pct", "Share of team possessions he ends with a shot, free throws or a turnover while on the floor.", "20% is average; 30%+ is a lead option."),
    Metric("pts36", "Points per 36", "role", "num", "Points per 36 minutes played.", ""),
    Metric("ts", "True shooting %", "higher", "pct", "Points per shooting possession, counting threes and free throws: PTS / (2 × (FGA + 0.44 × FTA)). All minutes.", ""),
    Metric("fg3", "3-point %", "higher", "pct", "Made threes per three attempted. Percentile ranks a shrunk value (150 league-average attempts added) and needs 75+ attempts.", ""),
    Metric("fg3a36", "3PA per 36", "style", "num", "Three-point attempts per 36 minutes.", ""),
    Metric("ast_pct", "Assist rate", "higher", "pct", "Share of teammates' made shots he assisted while on the floor (estimate).", ""),
    Metric("tov_pct", "Turnover rate", "lower", "pct", "Turnovers per play he ends: TOV / (FGA + 0.44 × FTA + TOV).", ""),
    Metric("orb_pct", "Off. rebound rate", "higher", "pct", "Share of available offensive rebounds he grabs while on the floor (estimate).", ""),
    Metric("drb_pct", "Def. rebound rate", "higher", "pct", "Share of available defensive rebounds he grabs while on the floor (estimate).", ""),
    Metric("stl_pct", "Steal rate", "higher", "pct", "Steals per opponent possession while on the floor (estimate).", ""),
    Metric("blk_pct", "Block rate", "higher", "pct", "Share of opponent 2-point attempts he blocks while on the floor (estimate).", ""),
    Metric("ft", "Free-throw %", "higher", "pct", "Made free throws per attempt. Percentile needs 40+ attempts.", ""),
    Metric("unast", "Unassisted share", "style", "pct", "Share of his made field goals that were not assisted (self-created).", ""),
    Metric("rim_share", "Rim share", "style", "pct", "Share of his shots within 4 feet.", ""),
    Metric("rim_fg", "FG% at the rim", "higher", "pct", "Field-goal percentage within 4 feet. Percentile needs 40+ rim attempts.", ""),
    Metric("pts", "Points", "role", "num", "Points in the game.", ""),
]
BY_ID = {m.id: m for m in METRICS}


def as_json(bench: dict | None = None) -> list[dict]:
    """bench: metric id -> league benchmark text computed at build time (overrides the static text)."""
    out = []
    for m in METRICS:
        d = asdict(m)
        if bench and m.id in bench:
            d["benchmark"] = bench[m.id]
        out.append(d)
    return out
