// Capture every main route at phone size. Usage: npm run preview & then npm run shots
// Optional env: BASE (default http://localhost:4173/), OUT (default ../screenshots), SCHEME (dark|light)
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, readdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

const BASE = process.env.BASE || 'http://localhost:4173/'
const OUT = process.env.OUT || '../screenshots'
const SCHEME = process.env.SCHEME || 'dark'
mkdirSync(OUT, { recursive: true })

const meta = JSON.parse(readFileSync('public/data/meta.json', 'utf8'))
const week = JSON.parse(readFileSync(`public/data/week/${meta.upcomingWeek}.json`, 'utf8'))
const players = readdirSync('public/data/player')
const star = week.featured[0]?.id ?? players[0].replace('.json', '')
const qb = week.featured.find((p) => p.pos === 'QB')?.id
const routes = [
  ['week', ''],
  ['matchup', `matchup/${week.pinned}`],
  ['team', `team/${week.pinned.split('_')[3]}`],
  ['player', `player/${star}`],
  ...(qb ? [['player-qb', `player/${qb}`]] : []),
  ['players', 'players'],
  ['teams', 'teams'],
  ['learn', 'learn'],
  ['learn-colors', 'learn/colors'],
  ['search', 'search'],
]

// NBA routes (if NBA data was built)
let nba = null
try {
  const nm = JSON.parse(readFileSync('public/data/nba/meta.json', 'utf8'))
  const day = JSON.parse(readFileSync(`public/data/nba/day/${nm.days[0]}.json`, 'utf8'))
  const g = day.spotlight[0].game_id
  const star = day.featured[0]?.id ?? readdirSync('public/data/nba/player')[0].replace('.json', '')
  nba = { g, team: day.games.find((x) => x.game_id === g).home }
  routes.push(['nba-home', 'nba'], ['nba-game', `nba/game/${g}`], ['nba-team', `nba/team/${nba.team}`], ['nba-player', `nba/player/${star}`],
    ['nba-players', 'nba/players'], ['nba-teams', 'nba/teams'], ['nba-learn', 'nba/learn'], ['nba-learn-court', 'nba/learn/nba-court'])
} catch { /* NBA not built */ }

const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, colorScheme: SCHEME, isMobile: true, hasTouch: true })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push(String(e)))
for (const [name, path] of routes) {
  await page.goto(`${BASE}#/${path}`)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${OUT}/${name}-${SCHEME}.png`, fullPage: true })
  console.log('shot', name)
}
// Teams scatter view
await page.goto(`${BASE}#/teams`)
await page.waitForLoadState('networkidle')
await page.getByRole('tab', { name: 'Offense vs defense' }).click()
await page.waitForTimeout(200)
await page.screenshot({ path: `${OUT}/teams-chart-${SCHEME}.png`, fullPage: true })
// Info sheet open on the matchup page
await page.goto(`${BASE}#/matchup/${week.pinned}`)
await page.waitForLoadState('networkidle')
await page.getByRole('button', { name: /how to read/i }).first().click()
await page.waitForTimeout(300)
await page.screenshot({ path: `${OUT}/sheet-${SCHEME}.png` })
await browser.close()
if (errors.length) { console.error('Console errors:\n' + errors.join('\n')); process.exit(1) }
