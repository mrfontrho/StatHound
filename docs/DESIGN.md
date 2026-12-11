# StatHound — Design Doc (v0.6: NFL + NBA built, GitHub Pages)

> A data-first NFL stats app (NBA later) built on free nflverse data. It is designed for a phone. It focuses on **player trends, team tendencies and upcoming matchups**, and every stat comes with the context needed to read it.
>
> Mockups: https://claude.ai/artifact/9HmFuf5pSuyHRYdbu1yG8w. The **Mobile v2** page is current; **Desktop v1** is superseded. All data shown in them is fictional.

---

## v0.5: built and revised after expert review
v1 was built, then reviewed by an agent playing an analytics fan who is also a dataviz/UX expert. v2 carries the fixes: one color point of view, an EPA-based mismatch score, a stricter watch list and change detection, value-bearing rank pairs, sample-size hatching, and sortable Teams/Players tables. The full list is in `docs/reviews/v1-expert-review.md`.

## 0. What changed in v0.3, and why

| Your direction | What I changed | Where I'm pushing back or adding |
|---|---|---|
| Must work on my phone | Mobile-first information architecture with a bottom tab bar, single-column cards, tap instead of hover. Installable as a home-screen app (PWA) that works offline. | I'm **dropping in-browser DuckDB as the main engine** I recommended in v0.2. Real file check: the 2026 play-by-play file is 15 MB and 2025 is 22 MB, and the DuckDB-WASM engine itself is several MB. That's too heavy for a phone on cellular. Instead, the nightly job pre-computes **small per-screen JSON files** (tens of KB each). |
| Architecture where Claude does the work | The pipeline, the app, the tests and the deploys all live in this repo and run on GitHub Actions. I write the code and open PRs with phone-sized screenshots. You review and merge from your phone. | Hosting is **GitHub Pages** (decision 8). The only manual step is turning Pages on once (§6.4). |
| Intuitive on mobile; help users interpret stats | A three-layer orientation system (§3.3), one color meaning across the whole app, plain-language captions on every chart. | My v1 mockups broke their own rules: blue and orange meant both "team" and "good/bad". Fixed (§3.1). |
| Data is stale, so focus on trends and tendencies | The Game view's box score scrubber and live-style win-probability chart drop to Phase 3. Player pages lead with **"What's changing"**, and team pages lead with **"Identity"** (tendencies). | Trends invite overreaction. A change is flagged only when it beats a noise threshold (§4.2). |
| Upcoming matchups in the context of opponent strengths and weaknesses | New **This Week** home screen and **Matchup** screen (§5). Offense ranks are paired against the defense ranks they face, zone and gap maps overlay usage on vulnerability, and opponent-aware player cards. | It must stay *descriptive*: no "will", "should exploit" or win picks. It shows schedule strength and injuries alongside the ranks so they aren't over-read. |

**Verified today from this environment:** nflverse release files download fine. The 2026 schedule shows Weeks 1–13 played (193 games) and Week 14 listed with `spread_line` and `total_line`. Injuries (80 KB) and snap counts (177 KB) files for 2026 exist. So I can develop and test against real data in my own sessions.

---

## 1. Decisions log

| # | Decision | Date |
|---|---|---|
| 1 | Personal tool, maybe shared free with friends | 2026-12-11 |
| 2 | Day-old data is fine (nightly batch) | 2026-12-11 |
| 3 | ~5 seasons of history (2022–2026) | 2026-12-11 |
| 4 | NFL first. NBA after NFL is proved out. | 2026-12-11 |
| 5 | **Mobile-first**. Desktop gets the same app at a wider layout. | 2026-12-11 |
| 6 | **Claude builds and maintains**. The user reviews PRs and does a one-time account setup. | 2026-12-11 |
| 7 | Focus: player trends, team tendencies, upcoming matchups | 2026-12-11 |
| 8 | Host on **GitHub Pages** (public, unlisted URL; no extra accounts) | 2026-12-11 |
| 9 | No fixed favorite team: This Week **auto-pins the biggest mismatch** (largest gap between an offense's rank and the defense it faces) and lists players facing a weak spot. Users can follow teams/players (stored on the device). | 2026-12-11 |
| 10 | Keep betting lines (spread, total) as context when available | 2026-12-11 |

---

## 2. UX review of v1 (desktop mockups), problem → fix

1. **Multi-panel dashboards assume width and hover.** On a 390 px screen, side-by-side panels become a long scroll of tiny charts, and tooltips don't exist. → One column, one idea per card. Tap a mark to show its value in a **readout bar above the chart**, not in a tooltip under your thumb.
2. **The color meanings conflicted.** Blue/orange were the two teams *and* good/bad. → Teams are identified by label and position (left = offense, right = defense). Color always means the same thing (§3.1).
3. **Ranks and percentiles were mixed together.** → **Teams get ranks** (1st–32nd, 1st = best for that side). **Players get percentiles** among qualified players at their position. One element never shows both.
4. **Usage stats were colored like performance.** A rising target share was painted as "good". → **Role** (usage/volume) stats are grey, **efficiency** stats are blue/orange, and **style** stats (pass vs run) use teal/violet.
5. **Explorer = filter soup on a phone.** → Phase 1 has no free-form query builder. Each screen carries curated presets: Season / Last 4 / Last 8, close games only, schedule-adjusted. The Explorer comes back later as a desktop/landscape tool.
6. **Dense charts.** A beeswarm with 78 dots and a 32-team scatter with labels collide on a phone. → Show at most ~13 bars per chart, label marks directly, and on phones label only the highlighted teams.
7. **Seven-column tables.** → Cards on phones; at most 3 numeric columns per row, and tap a row to open its detail.
8. **No orientation at all.** v1 assumed the user already knows EPA, CPOE and PROE. → The three-layer help system (§3.3).
9. **Freshness was invisible.** → "Data through Week 13 · updated Tue 6:05 AM" appears in the header of every screen.
10. **Game-recap features got top billing** even though the data is a day old. → Demoted to a "Last game" card on the team page in Phase 3.

---

## 3. Mobile UX system

### 3.1 One visual language
| Meaning | Color | Used for |
|---|---|---|
| Better than average | Blue `#5AA9FF` | Efficiency stats, good team ranks (1st–10th), player percentiles ≥ 50 |
| Worse than average | Orange `#F59E4B` | Bad ranks (23rd–32nd), percentiles < 50, defensive weak spots |
| Middle / neutral | Grey | Ranks 11th–22nd, role/volume stats |
| Style (not good/bad) | Teal ↔ violet | Run ↔ pass tendencies (PROE) |

Blue/orange instead of green/red is easier for color-blind users to tell apart, and the shades also differ in lightness. Every colored value also has its text label, so color is never the only signal.

### 3.2 Navigation and layout
- **Bottom tab bar:** This Week · Teams · Players · Learn. Search sits top-right on every screen.
- A **back chevron** in the header. Every screen has a **shareable deep link** (team, player, matchup, week).
- Segmented controls for the main choice on a screen ("KES has the ball / BIS has the ball", "Offense / Defense"). Horizontally scrolling chips for metric choice.
- Touch targets ≥ 44 px, body text 15 px, captions ≥ 12 px (chart tick labels 11 px). Supports system **light/dark mode** and Dynamic Type, and respects reduced-motion settings.
- **Performance budget:** first load < 2 s on 4G for a mid-range phone, < 200 KB gzipped JS, each screen's data < 60 KB gzipped. The app works offline from cache after the first visit.

### 3.3 Orientation: three layers of help
1. **Always visible:** every chart has a one-line plain-language subtitle ("Up = passing more", "Orange = gives up a lot here"), and every number carries its rank or percentile.
2. **One tap away:** the ⓘ button on each chart opens a **How to read** bottom sheet with an annotated example (numbered callouts), what "good" looks like (benchmark scale), and caveats (sample size, modeled vs counted).
3. **When you want it:** **Learn** tab: first-run "three things to know" card, glossary search, and a 60-second tour.

### 3.4 Mobile chart rules (I'll enforce these in code review)
- Vertical scroll only. The only horizontal scrolling is chip rows.
- Tap to inspect; never rely on hover.
- No dual axes. Heatmaps ≤ 4 columns. ≤ 13 bars. Always show the season or league reference line.
- Charts read left to right in time. "Up" always means "more" or "better" for the stat named, and the subtitle says which.
- Show the sample size (n) on splits and cells. Fade small samples.

---

## 4. Screens (mobile IA)

| Screen | Purpose | Key modules (see mockups) |
|---|---|---|
| **This Week** (home) | What's coming up and where the gaps are | Freshness stamp, first-run tips, week switcher, pinned "Your team" card, all games with each game's **biggest offense-vs-defense rank gap** and market line |
| **Matchup** | Strengths vs weaknesses for one game | Side toggle. **Rank pairs**: offense rank vs the rank of the defense it faces across 9 categories, plus a schedule-adjusted switch. **Where strengths meet weaknesses**: auto-generated factual sentences + zone map (pass) or gap strip (run). **Players to watch**: player percentile vs opponent rank against his position. **Context**: last-4 trend, schedule strength, injury report |
| **Team** | Tendencies and how well they work | Offense/Defense tabs. **Identity chips** (style, grey). **How well it works** (rank cards). PROE heatmap (offense) or vulnerability map + run-gap strip (defense). Weekly trend line vs league average |
| **Player** | Role and efficiency trends | **What's changing** (last 4 vs prior 4, role vs efficiency). Week-by-week chart with metric chips and tap readout. Percentiles vs position. **Next opponent** card. Game log with the opponent defense's rank per game |
| **Learn** | Orientation | How-to-read sheets per chart type, EPA explainer with benchmarks, color key, glossary |
| Later | | Leaders (curated leaderboards by position), Last-game card, Explorer (desktop), NBA |

### 4.1 Player trend metrics (all computable from free nflverse data)
- **Role:** snap share (snap counts), target share, air-yards share, rush share, red-zone target/carry share, WOPR.
- **Efficiency:** EPA/target, EPA/carry, yards per team pass attempt, catch rate over expected (from the `cp` column), success rate, aDOT; for QBs EPA/dropback, CPOE, sack rate.
- **Not available free:** routes run, true pressure rate (charting coverage varies), tracking-based separation. Don't build UI that depends on them.

### 4.2 Trend honesty rules
- Windows: Season, Last 4, Last 8. "What's changing" compares the **last 4 games with the 4 before them**.
- A change is labeled notable ("Bigger role lately") only if it exceeds **1.5 × its standard error**. Otherwise it reads "Steady".
- Rolling lines use 3 games. The season average is always drawn. Byes show as gaps, not zeros.

---

## 5. Matchup engine (spec)

**Inputs (nflverse):** play-by-play (current + prior season), schedules (upcoming games, `spread_line`, `total_line`, rest days), rosters (positions), injuries (weekly report status), snap counts, participation/FTN charting where available.

**Team unit profiles** (offense and defense, garbage time excluded):
| Category | Metric |
|---|---|
| Overall | EPA/play, success rate |
| Pass | EPA/dropback, sack rate, QB-hit rate, explosive pass rate, aDOT |
| Rush | EPA/carry, success rate, explosive rush rate |
| Situational | 3rd-down conversion, red-zone TD rate, turnover rate |
| Zones | Pass EPA by air-yards band (behind / 0–9 / 10–19 / 20+) × direction (L/M/R). Rush EPA by run direction (5 gaps). For both: offense *usage share* and defense *EPA allowed* |
| Vs position | Targets / EPA allowed to WR, TE, RB (joined via rosters) |

**Windows and adjustment:** season, last 4, and **schedule-adjusted** (iterative opponent adjustment of EPA/play: each unit's raw number corrected by the average strength of the units it faced, repeated until it converges). Small zone samples are **shrunk toward the league mean** (empirical Bayes) before ranking.

**"Where strengths meet weaknesses" generation:**
1. For each category, gap = (defense rank − offense rank). Positive means the offense's strength meets the defense's weakness.
2. Keep categories where both sides pass minimum samples. Take the top 2 by |gap| for each side of the ball.
3. Render from fixed **factual templates**: "{OFF} {does X} on {share} of {plays} ({rank}). {DEF} allows {value} there ({rank})."
4. Banned words in templates (enforced by a test): *will, should, exploit, advantage, lock, smash, expect*.

**Context block (always shown):** last-4 vs season rank movement, schedule strength faced by each unit, injury report entries with their report date, market line labeled as such.

**Week view gap line:** each game card shows its single largest rank gap.

---

## 6. Architecture (built and run by Claude)

### 6.1 Overview (as built)
```
GitHub repo (this one)
├─ pipeline/        Python + DuckDB/pandas
│    ingest (nflverse release files) → team metrics, players, schedule adjustment → view builders
│    output: app/public/data/{meta, search, week/<n>, team/<T>, player/<gsis_id>, matchup/<game_id>}.json
├─ app/             Vite + React + TypeScript PWA, hash router, hand-built SVG charts, service worker
├─ .github/workflows/pages.yml   on push + daily 11:17 UTC: build data → pytest → build app → deploy to Pages;
│                                 a failed scheduled run opens an issue and the old site stays live
└─ CLAUDE.md        conventions
```

**Why per-screen JSON instead of in-browser SQL:** phones get small, cacheable files. There's no multi-MB engine download and no memory pressure. And every number the app shows was computed and tested in Python before it shipped. If a future desktop Explorer needs ad-hoc queries, it can load DuckDB-WASM lazily on that screen only.

**Approximate sizes:** ~32 team files, ~600 player files and 16 matchup files per week, each 10–60 KB gzipped. The whole data set is ≈ 20–30 MB on the CDN; a phone downloads only what it opens.

### 6.2 How I keep it correct without you watching
- **Metric registry** (YAML, numerator/denominator) generates the Python aggregation code, the TypeScript labels and the tooltip/glossary text, all from one source.
- **Data tests (pytest):** counted stats match nflverse weekly player and team stats exactly. EPA/CPOE sums match nflverse. Every rank lies in 1–32. Every percentile has its minimum sample. Matchup sentences contain no banned words.
- **Schema contracts:** the build fails if a JSON file doesn't match its schema, so the app never sees a surprise shape.
- **Nightly safety:** if validation fails, the nightly job **keeps yesterday's data live** and opens a GitHub issue with the failure. A bad build never ships.
- **Visual checks:** Playwright renders each screen at 390×844 (and 1280 wide) on every PR. Screenshots are attached to the PR so you can review on your phone.

### 6.3 Workflow
1. You ask for something (chat, a GitHub issue, or a comment on the mockups).
2. I implement it on a branch and open a PR with a summary and screenshots.
3. You review from the GitHub mobile app and merge. The deploy runs automatically.
4. Optional, if you want it: a weekly scheduled check in which I review the nightly runs and data freshness and report problems. (Not set up yet; your call.)

### 6.4 One-time setup only you can do (~1 min)
1. GitHub repo → Settings → Pages → Build and deployment → Source: **GitHub Actions**.
2. Re-run the "Build data and deploy" workflow (Actions tab), or push any commit.
3. Open https://mrfontrho.github.io/StatHound/ on your phone and choose "Add to Home Screen".

### 6.5 Cost
$0/month (GitHub Pages; Actions minutes are free for public repos). An optional domain is ≈ $10–15/yr. Free-tier limits are as I last knew them, so check them at setup.

---

## 7. Data sources (NFL, free)
| Dataset (nflverse releases) | Use |
|---|---|
| `pbp/play_by_play_{season}` | All efficiency, tendency, zone and situational metrics (EPA, WP, CPOE, xpass/PROE, air yards, run gap) |
| `schedules/games` | Upcoming matchups, results, rest, market lines |
| `snap_counts` | Snap share (role trends) |
| `injuries` | Weekly report status for matchup context |
| `rosters`, player id map | Positions and joins |
| NGS weekly, FTN charting, participation | Extras where coverage exists (time to throw, pass rushers); always labeled with their coverage |

Attribution: an "About the data" page credits nflverse, with a license note for each dataset.

---

## 8. Metric registry and context engine
These are unchanged from v0.2 in principle:
- Every metric is defined once as a numerator/denominator with `kind: counted | derived | modeled`, a minimum sample, and `polarity: higher_better | lower_better | style | role`. **Polarity drives color** (§3.1).
- Garbage time is excluded by default (WP < 10% or > 90%, except the last 2 minutes of each half). Tendency stats also use a "close games" filter (WP 20–80%).
- Baselines everywhere: league average, rank/percentile, and n.

---

## 9. Roadmap
| Phase | Scope | Exit criteria |
|---|---|---|
| **0. Foundation (~1 wk)** | Repo scaffold, CLAUDE.md, pipeline ingest for 2022–2026, metric registry (~15 metrics), data tests, CI | Data tests green. Counted stats match nflverse. |
| **1. Phone MVP (~3–4 wks)** | PWA shell + tabs, This Week, Matchup, Team, Player, Learn sheets, nightly build + GitHub Pages deploy | You use it on your phone for Week 15–17 decisions without asking "what does this mean?" |
| **1.5 Polish** | Light mode, search, Leaders, share links, offline caching, schedule-adjusted ranks | Lighthouse mobile performance ≥ 90 |
| **2. Off-season** | Season-in-review views, prior-season comparisons, desktop Explorer (lazy DuckDB-WASM) | |
| **3. NBA** | Data spike first (lineup reconstruction ≥ 98%), then the same IA adapted to NBA | |

Timing assumes I'm doing the build in sessions you kick off. Calendar time depends mostly on how often you review and merge. Note the regular season ends in early January; if Phase 1 slips, the matchup screen gets its first real use in the playoffs.

---

## 10. Risks
| Risk | Mitigation |
|---|---|
| nflverse file layout or columns change | Schema checks in ingest. The nightly job fails safe and keeps yesterday's data. |
| Matchup screen read as a prediction | Factual templates, banned-word test, context block, "Isn't a prediction" note in How to read |
| Small samples in zone splits | Shrinkage, n shown, faded cells, minimum samples |
| Phone performance | Per-screen JSON, budgets enforced in CI (bundle size and data size checks) |
| You aren't around to merge | Data refresh is fully automatic and needs no merges. Only feature changes wait on you. |

---

## 11. Open questions
Answered: pinned team (auto: biggest mismatch), lines (keep), hosting (GitHub Pages), go-ahead (built).

## NBA (v2, 2026-12-11)
- **Data:** sportsdataverse ESPN play-by-play, box scores and schedule. No pregame lines and no injury feed. Availability is inferred from box scores.
- **Screens:** Games (day chips, offense-vs-defense edges with a ± band, soft-zone scorers), Game, Teams (table plus quadrant), Team, Players (G/F/C tables), Player, Learn.
- **Metrics:**
  - Team stats are per 100 possessions, with clock-aware garbage time excluded.
  - Shot zones use points per shot. Defensive zones are heavily shrunk.
  - Ratings are schedule-adjusted, plus a home-court term.
- See `docs/reviews/nba-v1-expert-review.md` for the review and the v2 changes.
