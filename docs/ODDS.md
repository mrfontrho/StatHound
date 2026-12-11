# Betting odds and +EV: decisions (not built yet)

Status: **planned, not started.** These are the owner's choices from December 2026. Nothing below is in the app yet.

## Goal
Show FanDuel prices next to StatHound's data and flag +EV (positive expected value) bets.

## Decisions

| Question | Choice | Notes |
|---|---|---|
| Odds source | **The Odds API, free tier** | FanDuel has no public API, and scraping its site breaks its terms. The Odds API carries FanDuel plus sharp books such as Pinnacle. The free tier is roughly 500 requests a month; check current limits before building. The key is entered through a secure form, never pasted in chat or committed. |
| How +EV is decided | **Both, side by side** | Main signal: remove the bookmaker's cut (de-vig) from a sharp line (Pinnacle or the market consensus) to get a fair price, and flag FanDuel prices that beat it. Second opinion: StatHound's own win and cover probabilities from its ratings. |
| Freshness | **On demand from the phone** | The page fetches current odds when opened or on refresh. The API key is stored on the phone only and never goes into the public site or the repo. Each refresh uses part of the monthly allowance. |
| Markets | **Undecided** | Options: game lines (moneyline, spread, total for NFL and NBA; covered by the free tier) and/or player props (need a paid plan and use requests fast; would tie in with the Stat lines "reached" number). |

## Things to resolve before building
- **No-predictions rule.** CLAUDE.md says generated text is factual, with no predictions. The sharp-line method fits that rule. The model "second opinion" does not, so the rule needs an explicit, scoped exception for the odds screen (owner's call), and the model must be tested on past seasons before it is shown.
- **Markets.** Pick game lines, props, or both. Props need a paid plan.
- **Request budget.** Estimate refreshes per day against the free-tier allowance; cache responses on the phone for a few minutes.
- **Hosting.** The site is static on GitHub Pages and rebuilt daily, so live odds must be fetched by the browser. Check that the API allows browser (CORS) requests; if not, a small proxy is needed, which changes the "key stays on the phone" choice.
