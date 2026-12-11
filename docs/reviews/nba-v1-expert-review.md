# NBA v1: expert review and what changed in v2

The reviewer agent (persona: sports data enthusiast with expertise in data visualization and UX) reviewed NBA v1 on a phone. Each finding is listed with what v2 did about it.

## Must fix
1. **Opponent FG% by zone is mostly noise.** v1 ranked defenses by FG% allowed per zone, shrunk lightly (k=40).
   - v2 measures zones in points per shot (PPS).
   - Defensive PPS is shrunk hard: k=300 attempts for 2s, k=750 for 3s.
   - Matchup facts now use the shot *frequency* each defense allows, which is steadier.
   - Team pages add "shot quality allowed": opponent shot mix × league PPS per zone.
2. **The "weak spot" feature didn't measure what its label said.** v1 compared a player's top zone to the opponent's FG% rank there.
   - v2 computes a shot-mix-weighted gap: opponent's shrunk PPS allowed minus league, over every zone that holds 15%+ of the player's shots. It is shown in points per 100 of his shots.
   - Featured players need TS% at or above the 60th percentile, usage of 20%+, and a gap of +2 or more. At most one per game, and only players who played their team's last game.
   - The per-game list is renamed "biggest offensive load".
3. **3P% percentiles had no minimum attempts.**
   - v2 ranks a shrunk 3P%: (3PM + 150 × league) / (3PA + 150).
   - A 3P% percentile needs 75+ attempts. FT% needs 40+ attempts and rim FG% needs 40+ rim attempts.
   - Attempt counts are shown next to the value.
4. **On the court chart, big zones visually outweighed the stat.** Replaced by zone bars:
   - Bar length = shot share, with a tick at the league share.
   - Color = PPS vs league from the subject's point of view, grey within ±0.03.
   - One fixed legend; tap a row for FG% and counts.
5. **"Biggest mismatch" mostly meant "a great offense plays tonight."**
   - Renamed "Best offense-vs-defense edges".
   - The edge adds a home-court term measured from this season's games.
   - Each edge shows a 2-SE band (per-game rating SD about 13, so SE = SD × √(1/games_o + 1/games_d)), and edges inside the band are labeled "within normal noise".
   - The strength-vs-strength game now leads the list when one exists.
6. **Build timing and dates.**
   - The cron now runs at 10:17 UTC.
   - The app picks the day from the device's date.
   - Yesterday's games are kept with final scores.

## Should fix
- **Garbage time** is now clock-aware and sticky. In the 4th quarter or OT it starts at a margin of 25+ with 9+ minutes left, 20+ with 6–9, 15+ with 3–6, or 10+ under 3. That is about 8% of possessions.
- **Benchmarks** are computed at build time and stored in `meta.json`: league averages for team stats, the qualified-player median for player stats.
- **Player stats use all minutes**, and the app now says so in footnotes. Box scores have no clock split.
- **Player TOV%** is now TOV / (FGA + 0.44 × FTA + TOV).
- **Team points** now count every scoring play by the team. New tests check two things with garbage time off: points match the box score in more than 99% of team-games, and play-by-play possessions land within ±4% of the box-score estimate.
- **Line charts** (LineTrend and WeekBars) now label the y-axis min and max.
- **Game page:**
  - Rest, back-to-back and availability chips sit at the top.
  - New "Expected offense" card.
  - Turnover, rebounding and free-throw rows fold away.
- **Availability from box scores:**
  - "Recently out" lists regulars (15+ min/game) missing from their team's latest games, on game and team pages.
  - Player pages get a "missed last N" chip and a minutes-trend chip.
  - Home game cards show counts.

## Nice to have (done)
- FT% and unassisted share were added for guards (FT% for forwards too).

## Not done
- Lineup-based on/off and garbage-time-free player rates. Both need lineup reconstruction.
