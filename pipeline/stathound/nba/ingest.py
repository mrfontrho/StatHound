"""Download sportsdataverse NBA release files (ESPN-sourced) into a local cache."""
from __future__ import annotations

import time
from pathlib import Path

import requests

BASE = "https://github.com/sportsdataverse/sportsdataverse-data/releases/download"


def files_for(season: int) -> dict[str, str]:
    """season = the year the season ends (2026-27 -> 2027), as sportsdataverse names it."""
    return {
        "pbp": f"espn_nba_pbp/play_by_play_{season}.parquet",
        "team_box": f"espn_nba_team_boxscores/team_box_{season}.parquet",
        "player_box": f"espn_nba_player_boxscores/player_box_{season}.parquet",
        "schedule": f"espn_nba_schedules/nba_schedule_{season}.parquet",
    }


def fetch(season: int, cache_dir: Path, max_age_hours: float = 6.0) -> dict[str, Path]:
    cache_dir.mkdir(parents=True, exist_ok=True)
    out: dict[str, Path] = {}
    for key, rel in files_for(season).items():
        dest = cache_dir / f"{key}_{season}.parquet"
        fresh = dest.exists() and (time.time() - dest.stat().st_mtime) < max_age_hours * 3600
        if not fresh:
            resp = requests.get(f"{BASE}/{rel}", timeout=180)
            resp.raise_for_status()
            tmp = dest.with_suffix(".part")
            tmp.write_bytes(resp.content)
            tmp.replace(dest)
        out[key] = dest
    return out
