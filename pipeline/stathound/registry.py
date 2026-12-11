"""Metric registry: one definition per stat, shared by the pipeline and the app.

polarity drives color in the app:
  higher -> higher is better (blue when good)
  lower  -> lower is better
  role   -> usage / volume, shown grey (more is not automatically better)
  style  -> tendency, shown teal/violet (neither good nor bad)
kind: counted (raw tally), derived (ratio of counts), modeled (uses an nflverse model)
"""
from __future__ import annotations

from dataclasses import asdict, dataclass


@dataclass(frozen=True)
class Metric:
    id: str
    label: str
    polarity: str
    kind: str
    unit: str  # pct | epa | num | sec
    definition: str
    benchmark: str = ""


METRICS: list[Metric] = [
    # Team efficiency (offense perspective; defense ranks invert polarity)
    Metric("epa_play", "EPA / play", "higher", "modeled", "epa",
           "Expected points added per play: how much each play changed the expected score.",
           "0.00 is average. About +0.10 is a top-5 offense; about −0.10 is bottom-5."),
    Metric("pass_epa", "Pass EPA / dropback", "higher", "modeled", "epa",
           "EPA per dropback, including sacks and scrambles.", "League average is usually slightly above 0."),
    Metric("rush_epa", "Rush EPA / carry", "higher", "modeled", "epa",
           "EPA per designed run (QB scrambles count as dropbacks).", "Most teams land between −0.15 and +0.05."),
    Metric("success", "Success rate", "higher", "modeled", "pct",
           "Share of plays with positive EPA.", "Around 44% is average."),
    Metric("explosive", "Explosive play rate", "higher", "counted", "pct",
           "Share of plays gaining 20+ yards (pass) or 10+ yards (run).", "Around 9% is average."),
    Metric("sack_rate", "Sack rate", "lower", "counted", "pct",
           "Sacks per dropback.", "Around 7% is average."),
    Metric("qb_hit_rate", "QB-hit rate", "lower", "counted", "pct",
           "QB hits (including sacks) per dropback. Free data does not include true pressures.", ""),
    Metric("third_down", "3rd-down conversion", "higher", "counted", "pct",
           "Share of 3rd downs converted to a first down or touchdown.", "Around 39% is average."),
    Metric("rz_td", "Red-zone TD rate", "higher", "counted", "pct",
           "Share of drives reaching the opponent 20 that end in a touchdown.", "Around 55% is average."),
    Metric("turnover_rate", "Turnover rate", "lower", "counted", "pct",
           "Interceptions plus lost fumbles per play.", ""),
    # Team style
    Metric("proe", "Pass rate over expected", "style", "modeled", "pct",
           "How much more often a team passes than the nflverse model expects an average team would, "
           "given down, distance, field position, score and time. Close games only.", ""),
    Metric("early_pass", "Early-down pass rate", "style", "counted", "pct",
           "Pass rate on 1st and 2nd down in close games (win probability 20–80%).", "About 53% is average."),
    Metric("pace", "Seconds per play", "style", "counted", "sec",
           "Average game-clock seconds between snaps within a drive, close games only.", ""),
    Metric("shotgun", "Shotgun rate", "style", "counted", "pct", "Share of plays from shotgun.", ""),
    Metric("go_rate", "4th & short go rate", "style", "counted", "pct",
           "Share of 4th-and-1-to-3 plays in opponent territory, in close games (win probability 20–80%), where the offense ran a play instead of punting or kicking. Small samples: check the n.", ""),
    Metric("adot", "aDOT", "style", "counted", "num",
           "Average depth of target: air yards per pass attempt.", "About 8 yards is average."),
    # Player role
    Metric("target_share", "Target share", "role", "derived", "pct", "Share of his team's targets that went to him.", ""),
    Metric("air_share", "Air-yards share", "role", "derived", "pct", "Share of his team's air yards on throws to him.", ""),
    Metric("snap_share", "Snap share", "role", "counted", "pct", "Share of offensive snaps he played.", ""),
    Metric("rush_share", "Rush share", "role", "derived", "pct", "Share of his team's designed runs he carried.", ""),
    Metric("rz_share", "Red-zone share", "role", "derived", "pct",
           "Share of his team's red-zone targets (receivers) or carries (backs).", ""),
    # Player efficiency
    Metric("epa_target", "EPA / target", "higher", "modeled", "epa", "EPA on passes thrown to him, per target.",
           "About +0.15 is typical for a starting WR."),
    Metric("yptpa", "Yards / team pass att.", "higher", "derived", "num",
           "Receiving yards divided by his team's pass attempts in games he played. Rewards both volume and efficiency.", ""),
    Metric("croe", "Catch rate over expected", "higher", "modeled", "pct",
           "Catch rate minus the completion probability the nflverse model gave each target.", ""),
    Metric("epa_carry", "EPA / carry", "higher", "modeled", "epa", "EPA per carry.", ""),
    Metric("ypc", "Yards / carry", "higher", "counted", "num", "Rushing yards per carry.", ""),
    Metric("epa_db", "EPA / dropback", "higher", "modeled", "epa", "EPA per dropback (passes, sacks, scrambles).", ""),
    Metric("cpoe", "CPOE", "higher", "modeled", "cpoe",
           "Completion percentage over expected, from the nflverse completion model.", "0 is average; +3 is very good."),
]

BY_ID = {m.id: m for m in METRICS}


def as_json() -> list[dict]:
    return [asdict(m) for m in METRICS]
