# StatHound: working notes

Mobile-first NFL stats PWA. Python pipeline turns nflverse data into small per-screen JSON; a React app renders it. Hosted on GitHub Pages, rebuilt daily by `.github/workflows/pages.yml`.

Two leagues: NFL (nflverse) at `#/...` and NBA (sportsdataverse/ESPN) at `#/nba/...`. NBA screens are lazy-loaded.

## Layout
- `pipeline/stathound/` — ingest (nflverse release files), metrics, players, `build.py` writes `app/public/data/`.
- `pipeline/stathound/nba/` — NBA ingest, team metrics (possessions, four factors, shot zones), players, `build.py` writes `app/public/data/nba/`.
- `pipeline/tests/` — view-shape, size-budget and consistency tests. Run after any pipeline change.
- `app/src/` — Vite + React + TS. Hash router in `App.tsx`; pages in `pages/`; hand-built SVG charts in `charts.tsx`; explainers in `learn.tsx`.
- `docs/DESIGN.md` — product and design spec. `docs/mockups/` — design canvases.

## Commands
```
cd pipeline && pip install -r requirements.txt && python -m stathound.build && python -m stathound.nba.build && python -m pytest -q
cd app && npm ci && npm run build && npm run preview   # then: node scripts/screenshots.mjs
```

## Conventions (keep these)
- Color is driven by metric polarity: blue = good, orange = bad, grey = role/middle, teal/violet = style. Never color a role or style stat good/bad.
- NBA: per-100-possession team stats; garbage time = clock-aware, sticky (4th/OT: 25+ with 9+ min, 20+ 6–9, 15+ 3–6, 10+ under 3); zone efficiency = points per shot, defense shrunk hard; ranks 1–30 (tiers: top/bottom 10). Player rates use all minutes.
- Team ranks 1–32 (1st = best for that unit). Players get percentiles within position, only when qualified.
- Rates are ratio-of-sums. Garbage time (wp outside 0.10–0.90) is excluded from efficiency. Small-sample area stats are shrunk toward league average.
- Generated text is factual: no predictions. `build.py` asserts a banned-word list on matchup facts.
- Use the unicode minus (−) for negative numbers shown to users.
- Every chart card gets an ⓘ explainer topic and a one-line caption saying how to read it.
- Keep view JSON within the size budgets in `tests/test_views.py`.

## Product reviews
When the owner asks for a **product review**, run it through the agents in `.claude/agents/`:
1. Ask **product-owner** for a plan and a brief for each reviewer.
2. Send the briefs to **stats-reviewer**, **dataviz-reviewer** and **bettor-reviewer**, in parallel.
3. Give all three reports to product-owner. It triages each finding into Do / Later / No, with acceptance criteria for each Do.
4. Implement the Do list, then run the pipeline tests, a build and phone screenshots.
5. Ask product-owner to verify each change (good / needs work / bad). Route items back to the reviewer whose area they fall in when it asks, and iterate until product-owner signs off.
6. Commit, push, and report product-owner's closing summary to the owner.

Subagents cannot start other subagents, so the main session relays messages between product-owner and the reviewers. product-owner makes the calls; reviewers and product-owner never edit files.
