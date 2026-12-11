# v1 expert review and what v2 changed

The reviewer was an agent playing a sports-analytics fan who is also a dataviz and mobile-UX expert. It reviewed v1 from phone-size screenshots, the code and the generated data. Its verdict: "The base is good. But the main features don't do what they promise."

| # | Finding (summarized) | v2 response |
|---|---|---|
| M1 | Blue and orange flip meaning between screens (an opponent's 32nd is orange on one screen, blue on another) | One rule everywhere: **color = good or bad news for the team or player on screen**. Opponent ranks use `oppTier`. Matchup colors follow the offense's point of view, and a note on screen says so. The first-run tips and the Learn page explain it. |
| M2 | The pinned "mismatch" just restates the betting favorite. It used raw ranks even though it looped over adjusted metrics. | The mismatch is now an **EPA-unit edge on schedule-adjusted EPA/play** (offense over average + defense allowed over average). The top **3** are shown, plus a "strength vs strength" game when one exists. |
| M3 | One game dominates "players facing a weak spot", and it ranks by a role stat | Requires **≥60th percentile in an efficiency stat**, a real role, and a bottom-third opponent at that position. **One player per team.** The opponent's value is shown against the league average. |
| M4 | Rank pairs hide the values, and the bar color doesn't match its caption | Values sit under each chip. The bar is blue, orange or grey by who holds the edge. The view opens on 4 rows, expandable to all 10. |
| M5 | Small samples look as loud as large ones | Cells under the sample threshold are hatched and get no color. The color fades smoothly with n. Gaps show n. |
| M6 | Teams and Players tabs are bare name lists | Teams: a sortable table (net, offense, defense, success rate, PROE) and an offense-vs-defense quadrant scatter. Players: per-position sortable tables with 3 stats plus percentiles, and a "changing" badge. |
| M7 | "Notable" changes fire too easily | The bar is now **2 SE**, and the SE is the larger of the binomial and the game-to-game estimates. The ± range is shown. Flags dropped from 22% to 10% of player-metric pairs. |
| S1 | Week bars are colored against the player's own average, with no axis | Bars are one neutral color, with a top-value label, a labeled season line and a zero line. |
| S2 | The schedule toggle is half-applied | Adjusted rows are marked "adj.". The toggle is on by default from Week 6. |
| S3 | Red-zone TD rate includes garbage time; go rate is too loose | Drives starting with win probability outside 10–90% are excluded. Go rate counts only opponent territory in close games, with n shown. Pace was already neutral-only; the definition says so. |
| S4 | "−0.0"; windows unlabeled | Signed formatting never shows −0.0. Cards are labeled "season" or "last 4", and changes show the earlier value. |
| S5 | Matchup buries the useful parts | New order: What stands out → head to head → zones → players → context. The side switch is sticky. |
| S6 | Game cards show only the single biggest gap and repeat the pinned game | Each card shows both offense-vs-defense lines. Spotlighted games are left out of "Other games". |
| S7 | Played games still look upcoming | Final score shown, card dimmed (when the schedule has the result). |
| S8 | Injury report empty | Game statuses aren't posted until Friday. Practice participation (did not practice / limited) now shows before then. |
| N4 | Week arrows are small | Replaced with a row of week chips. |
| N6 | Defense ranks confuse casual readers | Added to the first-run tips. |

Deferred, and why:
- **FTN charting and NGS stats** (slot vs wide, pressure, rush yards over expected): they need new data sources and coverage checks.
- **Game-log scatter** against opponent strength.
- **OpenGraph share cards**: these need per-page static HTML, which GitHub Pages hash routing can't serve.
