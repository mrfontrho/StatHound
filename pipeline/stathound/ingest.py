"""Download nflverse release files into a local cache.

Every finished file is immutable for a given day, so we cache by name and
re-download only when the cache is older than ``max_age_hours``.
"""
from __future__ import annotations

import os
import time
from pathlib import Path

import requests

BASE = "https://github.com/nflverse/nflverse-data/releases/download"


def files_for(season: int) -> dict[str, str]:
    return {
        "pbp": f"pbp/play_by_play_{season}.parquet",
        "schedules": "schedules/games.csv",
        "snaps": f"snap_counts/snap_counts_{season}.parquet",
        "injuries": f"injuries/injuries_{season}.parquet",
        "roster": f"rosters/roster_{season}.parquet",
        # official weekly player stats: used only by tests, to check our counts match how books grade
        "player_stats": f"stats_player/stats_player_week_{season}.parquet",
    }


def fetch(season: int, cache_dir: Path, max_age_hours: float = 6.0) -> dict[str, Path]:
    cache_dir.mkdir(parents=True, exist_ok=True)
    out: dict[str, Path] = {}
    for key, rel in files_for(season).items():
        dest = cache_dir / Path(rel).name
        fresh = dest.exists() and (time.time() - dest.stat().st_mtime) < max_age_hours * 3600
        if not fresh:
            url = f"{BASE}/{rel}"
            resp = requests.get(url, timeout=120)
            if resp.status_code == 404 and key in ("snaps", "injuries", "player_stats"):
                # Optional datasets can lag at the start of a season.
                continue
            resp.raise_for_status()
            tmp = dest.with_suffix(dest.suffix + ".part")
            tmp.write_bytes(resp.content)
            os.replace(tmp, dest)
        out[key] = dest
    return out
