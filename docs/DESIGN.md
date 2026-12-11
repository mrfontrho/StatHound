# StatHound — Design Doc (v0.1, draft for critique)

> A data-first NFL + NBA stats explorer built on free box score and play-by-play (PBP) data.
> It has visual dashboards, advanced metrics and game-clock time series, and every number comes with context.

---

## 0. TL;DR: my position as your design partner

| Your ask | My pushback / refinement |
|---|---|
| "NFL **and** NBA" | Agreed as the vision, but **don't build both at once.** Build the core on NFL first, because nflverse is the most reliable free PBP source in sports. Run a one-week NBA data spike on day 1, because NBA data access is the biggest risk in the project. |
| "Time series based on **game clock**" | Game clock fits NBA well because play is continuous. **NFL plays are discrete:** about 150 snaps in 60 minutes, with the clock stopping often. Make the x-axis a choice: *game time · play # · possession/drive #*. Otherwise NFL charts become step functions with long flat stretches. |
| "Easy to filter on anything" | Unlimited filters turn into filter soup. Build **one situational filter model** that both sports share (period, clock, score margin, win probability, home/away, opponent, with/without player), plus saved views and URLs you can share. |
| "Advanced analytics" | Many "advanced" stats are **model outputs** (EPA, WP, xFG%), not counted facts. Since the app is meant to stay objective, **label modeled stats as modeled** and show where each one comes from. |
| "Focus on data, not subjective info" | Yes. But raw numbers without context mislead in their own way. Every stat ships with **rank, percentile, league baseline, sample size and a per-unit normalization.** That is the main way StatHound differs from a box score site. |
| "Free data" | Free doesn't mean licensed for any use. Some sources are open-licensed GitHub releases. Others are unofficial endpoints that block cloud IPs or forbid scraping. **Personal tool vs. public app changes the architecture.** I need your answer (see §11). |

---

## 1. Goals and non-goals

**Goals**
1. Answer *"how good, compared to whom, in what situations, and how did it unfold?"* for any player or team.
2. Use PBP to rebuild **any stat at any moment of a game**, not just final box scores.
3. Get from question to chart in seconds, with ≤ 3 clicks for common questions.
4. Be transparent: each metric has a definition, a formula, a source, and a counted/modeled label.

**Non-goals (for now)**
- Live/in-game data. It multiplies complexity (polling, partial games, corrections) and free live feeds are the least stable. Plan for it in the design and ship it later.
- Projections, rankings, "takes", fantasy advice, betting lines as opinions. (Vegas lines can appear as **context data**, e.g. nflverse `spread_line`, but never as recommendations.)
- Tracking data (player x/y every frame). It isn't free at scale. The NFL Big Data Bowl samples are research-only.

---

## 2. Data sources (free)

### NFL: strong
| Source | What | Notes |
|---|---|---|
| **nflverse** (`nflreadr` / `nflreadpy` / `nfl_data_py`; parquet on GitHub releases) | PBP from 1999 with ~370 columns, including **EPA, WPA, WP, Vegas WP, CPOE, xpass / PROE, air yards, xYAC, success**, drive/series ids and game_seconds_remaining. Also rosters, schedules, player stats, snap counts, NGS weekly summaries, FTN charting (recent seasons) and participation (varies by season). | The gold standard. Updated nightly in season. Check the license per dataset: some carry attribution or share-alike terms. |
| ESPN site API (unofficial) | Scoreboards and game summaries | Fallback only, undocumented. |

### NBA: weaker (this is the project's biggest risk)
| Source | What | Notes |
|---|---|---|
| **stats.nba.com** (via `nba_api`) | Richest data: PBP with player ids, shot x/y, box scores (traditional and advanced), lineups, tracking aggregates | Unofficial. Aggressive rate limits, **commonly blocks cloud/datacenter IPs**, and needs specific headers. Fine on a home machine, fragile on a server. |
| **cdn.nba.com liveData** | Per-game PBP JSON (recent seasons) with personId, x/y and possession | Static CDN, much friendlier than stats.nba.com. Fewer seasons covered. |
| **sportsdataverse / hoopR data releases** | ESPN-sourced NBA PBP and box scores (2002+) as GitHub release files | Easy bulk download. ESPN PBP has gaps: **lineups aren't given directly**, and period-start substitutions are often missing. |
| Basketball-Reference | Clean history | ToS restricts scraping and enforces rate limits. Use it for spot validation, not ingestion. |

**Spike deliverable (week 1):** for 1 season, prove we can get NBA PBP with player ids, shot coordinates and enough substitution data to **rebuild 5-man lineups for ≥ 98% of possessions**. Lineup reconstruction is what enables on/off, lineup net rating and stint charts, which are the best NBA features in this design. If the spike fails, the NBA feature set shrinks, and we need to know that early.

### Identity crosswalk
Each source uses different player and team ids (gsis_id, NBA personId, ESPN id, PFR id). nflverse ships an id-mapping table. For NBA we'll need our own `player_xref`. **Build this in sprint 1.** Bad joins are where stats apps quietly go wrong.

---

## 3. Architecture

```
 ┌───────────── ingest (batch, nightly) ─────────────┐
 │ Python jobs: nflreadpy · nba_api/cdn · hoopR files │
 │   → raw/ (immutable parquet, per source/season)    │
 └───────────────────────┬────────────────────────────┘
                         ▼
 ┌──────────── transform (dbt-duckdb or plain SQL) ──────────┐
 │ staged → canonical events → derived:                       │
 │  possessions, lineups/stints, game-state snapshots,        │
 │  garbage-time flags, per-game & per-situation aggregates   │
 └───────────────────────┬────────────────────────────────────┘
                         ▼
          DuckDB file + partitioned parquet (the "warehouse")
                         ▼
     API (FastAPI): metric registry → SQL generator → cache
                         ▼
     Web (React + TypeScript; Vega-Lite/Observable Plot + D3 for custom)
```

**Why this stack:**
- **DuckDB + Parquet:** the data is small enough. NFL PBP for all seasons is ~1.3M rows; one NBA season is ~600k events. DuckDB scans it in milliseconds on a laptop. Postgres isn't needed until there are multiple users.
- **Batch, not streaming:** matches how the free data actually updates.
- **A server-side API instead of shipping parquet to the browser (DuckDB-WASM):** WASM looks appealing and is worth considering if this stays a single-user tool. But a server keeps the metric logic in one place and lets you add heavy derived tables (lineups, RAPM) later.
- **Not Streamlit/Dash for the real app:** they work for a two-week prototype. They don't handle linked brushing across charts, scrubbable timelines, or fast interactions with many filters, and those are the core experience here. Prototype in notebooks or Streamlit to *validate metrics*, then build the real UI in React.

---

## 4. Data model

Share dimensions across sports. **Keep fact tables sport-specific.** Forcing football and basketball into one generic "event" schema loses meaning in both.

**Shared dimensions:** `season`, `team`, `player` (+`player_xref`), `game` (date, home/away, final score, venue, rest days).

**Shared time spine (this is what makes cross-sport time series possible):**
| column | meaning |
|---|---|
| `period` | quarter / OT number |
| `clock_remaining_s` | seconds left in the period |
| `game_elapsed_s` | seconds since tip/kickoff, OT handled consistently |
| `seq` | event/play order within the game |
| `possession_id` | NBA possession / NFL drive |
| `score_home`, `score_away`, `margin` | state *before* the event |
| `wp_home` | win probability before the event (NFL: nflverse; NBA: see §6) |
| `is_garbage_time` | derived flag (see §6) |

**NFL fact:** `nfl_play`, one row per play: nflverse columns plus our flags.
**NBA facts:** `nba_event` (one row per PBP event), `nba_possession`, `nba_stint` (5v5 lineup intervals with start/end `game_elapsed_s`), `nba_shot` (x, y, zone, distance, made, shot type).

**Game-state snapshots:** for any game we can compute a cumulative box score at time *t* as `SUM(... WHERE game_elapsed_s <= t)`. Precompute snapshots at each minute boundary and compute exact times on demand. That powers the "scrub the box score" feature (§7.2).

---

## 5. Metric registry (the most important design choice in the doc)

Every metric is defined **once** in YAML, and the API, the tooltips and the docs page are generated from it:

```yaml
- id: nba.ts_pct
  label: True Shooting %
  sport: nba
  kind: counted            # counted | derived | modeled
  numerator:   "SUM(pts)"
  denominator: "2 * (SUM(fga) + 0.44 * SUM(fta))"
  unit: pct
  higher_is_better: true
  min_sample: { field: fga, value: 50 }
  grain: [player, team, lineup]
  description: Points per shooting possession, accounting for 3s and FTs.
  source: computed from PBP/box

- id: nfl.epa_per_play
  label: EPA / play
  kind: modeled
  model: nflfastR EP model (nflverse)
  numerator: "SUM(epa)"
  denominator: "COUNT(*)"
  filters_default: { exclude: [kneels, spikes, no_play] }
```

Why this matters:
1. **Metrics are stored as numerator/denominator, never as precomputed rates.** Averaging per-game percentages is the most common stats-app bug: a 1-for-1 night counts as much as a 10-for-20 night. Ratio-of-sums aggregates correctly across *any* filter combination.
2. Minimum-sample rules live with the metric, so leaderboards automatically hide noisy 20-attempt leaders, or grey them out with a badge.
3. `kind: modeled` drives a small UI marker and a "how this is calculated" popover. That keeps the objectivity promise.
4. New metrics take minutes to add.

### Starter metric catalog

**NFL:** EPA/play, success rate, EPA/dropback, CPOE, aDOT, air yards share, target share, **WOPR**, YAC over expected (xYAC), PROE (pass rate over expected), early-down pass rate, pressure/sack rate (where charted), 3rd-down conversion over expected, WPA, red-zone TD rate, explosive play rate (≥ 20 yd pass / ≥ 10 yd rush), drive success (points/drive, plays/drive, start field position).

**NBA:** TS%, eFG%, usage%, AST%, TOV%, ORB%/DRB%, FTr, 3PAr, pace, ORtg/DRtg/Net (per 100 possessions), **four factors**, on/off net rating, lineup net rating, shot quality by zone vs league, rim/mid/3 frequency and accuracy, assisted rate on makes, clutch splits (last 5 min, margin ≤ 5), points per possession by play type where inferable.

**Later (worth it, but it's real modeling work):** NBA RAPM (ridge regression on stints), NBA xFG% (logistic model on distance/zone/shot type), NBA win-probability model, opponent-adjusted NFL EPA.

---

## 6. Context engine (what keeps the numbers honest)

These features turn a stats table into analysis. They are the main thing setting StatHound apart.

1. **Baselines everywhere.** Each value shows league average, rank, and percentile among qualified players at the same position or role. For example, show a WR's aDOT against WRs, not against all players.
2. **Sample size shown, not hidden.** Show `n` next to every rate. Rolling lines get confidence bands (Wilson interval for percentages, bootstrap for EPA). Small samples are visibly faded.
3. **Garbage-time filter (on by default, easy to toggle).**
   - NFL: exclude plays with WP < 10% or > 90% for the offense, except in the final 2 minutes of halves. This is the common analytics-community convention; let the user adjust the threshold.
   - NBA: a margin/time rule (e.g., margin ≥ 25 in Q4 with ≤ 6 min left, plus stricter thresholds as time drops). Document the rule. A WP-based rule comes once we have NBA WP.
4. **Pace/volume normalization.** Per 100 possessions (NBA) and per play/dropback/route (NFL). Per-game totals are available but never the default.
5. **Opponent context.** Show opponent strength next to game logs (opponent's season def EPA/play or DRtg rank) so a big game against a bottom-3 defense reads correctly.
6. **NBA win probability.** It isn't reliably in free data. MVP: a simple logistic model on (margin, time remaining, possession, pregame spread if available), trained on our own PBP history and published with a calibration plot. That's transparent and fits "modeled, labeled".

---

## 7. Screens and visualizations

Design principles: **one main question per screen**, **brushing and linking** (select a time range on one chart and every other panel filters), **diverging color only around a meaningful baseline** (league average), and **no radar charts**. Radars distort: changing the axis order changes the shape, and area grows with the square of the values. Use percentile bar cards instead.

### 7.1 Home: Scoreboard + "games worth a look"
- Grid of recent games, each card with a **win-probability sparkline**.
- Data-driven sort options: "biggest comebacks" (min WP of the eventual winner), "most volatile" (sum of |ΔWP|), "closest finish". These are facts computed from the data, not editorial picks.

### 7.2 Game view (the main screen)
```
┌──────────────────────────────────────────────────────────────┐
│ GAME FLOW: score margin (area) + WP line, x = game time       │
│  ▲ runs auto-annotated: "14-2 run, 7:12–3:40 Q2"              │
│  ◆ key plays: top-|WPA| markers, hover for description        │
│ ════════ brush to select a time window ════════               │
├──────────────────────────────────────────────────────────────┤
│ NBA: STINT CHART: one row per player, bars where on court,   │
│      colored by stint +/-                                     │
│ NFL: DRIVE CHART: each drive as a horizontal bar over field   │
│      position (own 0 → opp 0), colored by drive EPA,          │
│      result icon (TD/FG/punt/TO)                              │
├──────────────────────────────────────────────────────────────┤
│ BOX SCORE @ [time scrubber ◀━━━━●━━━━━▶ ]                     │
│ rebuilt from PBP up to the scrubber (or for the brushed window)│
└──────────────────────────────────────────────────────────────┘
```
- **Box score scrubber:** drag to 6:12 of Q3 and see the box score at that moment. Or brush Q4 only and see *the box score of the fourth quarter*. Most stats sites can't do this. PBP makes it cheap.
- **Cumulative stat race:** pick a stat (points, rush yards, EPA) and overlay players' running totals over game time. A dashed line shows that player's season-average pace for reference.
- **x-axis toggle:** game time / play # / possession #. Defaults are NBA = game time, NFL = play #, with game time available.

### 7.3 Player view
- **Percentile card** (stacked horizontal bars, 0–100, colored by percentile vs position peers) with ~10 key metrics. You can read the whole profile in about three seconds.
- **Season timeline:** game-by-game bars plus a rolling-average line with a confidence band. Opponent-strength strip underneath.
- **Splits explorer:** small multiples of the same metric split by quarter, score state (leading/tied/trailing), home/away, rest days, and with/without teammate X.
- **"When does it happen" heatmap:** stat by period × clock bucket (e.g., NBA scoring rate per 2-minute bucket across the season). This shows fatigue, rotation patterns, and closing usage.
- **NBA shot chart:** hexbins where **size = frequency** and **color = FG% vs league average from that spot** (diverging). Encoding both on one chart is far more informative than dots for makes and misses.
- **NFL target/throw map:** grid of pass location (left/middle/right) × air-yard bands. Cell = targets, color = EPA/target or CPOE.

### 7.4 Team view
- **Quadrant scatter:** offensive vs defensive efficiency for all teams (NFL EPA/play, NBA ORtg/DRtg), with diagonal lines of equal net rating. A brushable time window ("last 8 games") shows trends as arrows from the earlier position to the current one.
- **Tendencies:** NFL PROE by down & distance (heatmap), 4th-down go rate vs expected; NBA shot diet (rim/mid/3 share) vs league.
- **NBA lineups table:** 5-man and 2/3-man combos, minutes, net rating, four factors, with a minutes floor. It sorts and filters like a spreadsheet.
- **NBA assist network:** nodes = players (size = usage), edges = assist counts (thickness). Directed: who passes to whom.

### 7.5 Explorer (power-user query builder)
Uses the metric registry: **Metric(s) × Group by (player/team/season/game/quarter/lineup) × Filters → table + automatic chart.**
- The automatic chart follows simple rules: 1 metric × categories → sorted bar/dot plot; 2 metrics → scatter with league-average crosshairs; metric × time → line.
- **Beeswarm leaderboard:** every qualified player as a dot on the metric's axis, with the selected player highlighted. One look shows the whole distribution, which a ranked list doesn't.
- The entire state is in the URL, so you can share or bookmark any view.

### 7.6 Compare
2–4 players or teams side by side. Mirrored percentile bars, overlaid season timelines, and a "same situations" toggle that filters each player to the same subset (e.g., both QBs only on 3rd & 5+).

---

## 8. Filter model (shared across sports)

A **filter bar** of chips that stays the same on every screen. Each chip translates to a WHERE clause on the time spine or sport-specific columns:

| Group | Filters |
|---|---|
| Scope | season(s), season type, date range, last N games |
| Game | home/away, opponent, opponent tier, rest days, result |
| Situation | period, clock range, score margin range, WP range, **garbage time on/off**, **clutch preset** |
| Personnel | **with / without player(s) on field/court**, lineup (NBA), formation/personnel where charted (NFL) |
| NFL-specific | down, distance bucket, field zone, play type, shotgun/no-huddle, pass location / air yards |
| NBA-specific | shot zone/distance, shot type, assisted/unassisted, transition (time since change of possession) |

Presets ("Clutch", "Red zone", "3rd & long", "Non-garbage", "Last 10 games") cover 80% of use. Keep the full builder behind "More filters".

**Performance:** all filters run against `game_elapsed_s`-indexed PBP in DuckDB. Precompute player-game-period aggregates for the common paths, and fall back to raw PBP for rare combinations. Target: p95 < 300 ms for any filter change.

---

## 9. Roadmap

| Phase | Scope | Exit criteria |
|---|---|---|
| **0. Spike (1–2 wks)** | Pull 1 season each of nflverse PBP and NBA PBP. Prove NBA lineup reconstruction. Build the id crosswalk. Validate box totals against official box scores. | NBA lineup coverage ≥ 98%; reconstructed box scores match official ones on ≥ 99% of player-games. |
| **1. NFL MVP** | Warehouse, metric registry (~25 NFL metrics), Game view (flow + drive chart + scrubber), Player view, Explorer. Garbage-time filter. | Answers 10 benchmark questions (below) in ≤ 3 clicks each. |
| **2. NBA MVP** | NBA events/possessions/stints, shot charts, stint chart, lineups, on/off. | Same benchmark, NBA edition. |
| **3. Depth** | NBA WP model, xFG%, RAPM, Compare view, opponent adjustments, alerts ("player X's 10-game TS% is in the 95th percentile"). | Calibration plots published for every model. |
| **4. Freshness** | Near-live refresh during games (polling), if the data sources allow it. | |

**Benchmark questions for validating the UX:**
1. What is Team X's EPA/play on early downs in non-garbage time over the last 6 weeks, and how does it rank?
2. How does QB Y's CPOE change when trailing by 8+ vs. leading?
3. Show the WP curve of last night's game and the 3 plays with the biggest swing.
4. Which WRs have the highest target share on 3rd down (min 30 targets)?
5. What was the box score at halftime?
6. NBA: Team Z's net rating with vs. without Player A.
7. NBA: Player B's points per 100 possessions by quarter this season.
8. NBA: Player C's shot chart vs league in clutch time.
9. NBA: best 5-man lineups (min 100 possessions) by net rating.
10. NBA: when does Team Z go on its runs (heatmap by period/clock)?

---

## 10. Risks

| Risk | Mitigation |
|---|---|
| NBA endpoints block or rate-limit | Prefer GitHub-hosted releases and the static CDN. Run the stats.nba.com pull from a home machine if needed, then upload parquet. Cache everything; never re-fetch finished games. |
| Licensing for a public deployment | Keep a per-source license table. Show attribution in the UI. Don't redistribute raw data from ToS-restricted sources. |
| Metric definitions disagree with "official" numbers | Validation tests compare our counted stats to official box scores per game. Differences in modeled stats are documented, not hidden. |
| Scope creep (two sports, many charts) | Phase gates. The benchmark questions define "done". |
| Misleading small samples | Min-sample rules in the registry, faded rendering, CIs. |

---

## 11. Open questions for you (your answers change the design)

1. **Audience:** just you (and friends), or a public app? This decides licensing, hosting, and whether DuckDB-WASM/static hosting is enough.
2. **History depth:** NFL goes back to 1999 for nearly free, but NBA quality drops in older seasons. Is the last ~5 seasons enough for v1?
3. **Live:** is next-morning data acceptable for v1? (I strongly recommend yes.)
4. **Platform:** desktop web first? These charts need room. Mobile should be a read-only summary, not the full Explorer.
5. **Your stack comfort:** Python for data is a given. Are you OK with React/TS for the front end, or do you want a Python-only UI and accept its interaction limits?
6. **Which sport first?** I recommend NFL first for data reliability, with the NBA spike running in parallel. If NBA is what you care about most, we flip the order and accept more risk up front.
