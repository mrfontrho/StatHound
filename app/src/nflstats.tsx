import { StatLines, cols as c, type BoxRow, type StatDef, type StatLinesConfig } from './statlines'

/** NFL box row (pipeline/stathound/splits.py): 0 week, 1 opp, 2 home, 3 snaps, 4 team snaps, 5 att, 6 cmp, 7 pass yds, 8 pass TD,
 *  9 INT, 10 sacks, 11 dropbacks, 12 EPA on dropbacks, 13 carries, 14 rush yds, 15 rush TD, 16 EPA on carries, 17 targets, 18 rec,
 *  19 rec yds, 20 rec TD, 21 air yds on targets, 22 EPA on targets, 23 team targets, 24 team carries, 25 team air yds,
 *  26 air yds thrown, 27 CPOE sum, 28 CPOE count, 29 kneel-downs, 30 spikes. Counts are official (kneel-downs are carries,
 *  spikes are attempts), as books grade; EPA rates leave both out. Quarter rows carry columns 3+ (snaps are 0 there). */
export interface NflMore { q: (number[][] | null)[]; plays: number[][] }

type Defs = Record<string, StatDef>
const Y = { step: 5 } // yardage lines move in 5s
// a per-game rate on a handful of plays is noise: those games are stubs on the chart and left out of counts
const A10 = { minDen: 10, minLabel: '10 attempts' }, C5 = { minDen: 5, minLabel: '5 carries' }, T3 = { minDen: 3, minLabel: '3 targets' }
const RUSH: Defs = {
  'Rush yds': { label: 'Rushing yards', num: c(14), ...Y }, Car: { label: 'Carries', num: c(13) }, 'Rush TD': { label: 'Rushing TDs', num: c(15) },
}
const RECV: Defs = {
  Rec: { label: 'Receptions', num: c(18) }, 'Rec yds': { label: 'Receiving yards', num: c(19), ...Y },
  Tgt: { label: 'Targets', num: c(17) }, 'Rec TD': { label: 'Receiving TDs', num: c(20) },
}
// which defense a stat is filtered against: run stats by run-defense rank, catch and throw stats by pass-defense rank
const RUN_RATES = new Set(['YPC', 'EPA/car', 'Rush%'])
const PASS_RATES = new Set(['Cmp%', 'Y/A', 'EPA/db', 'Sack%', 'aDOT', 'CPOE', 'Catch%', 'Y/rec', 'Y/tgt', 'EPA/tgt', 'Tgt%', 'Air%'])
const SNAP: StatDef = { label: 'Snap share', num: c(3), den: c(4), pct: true, fullGame: true, step: 5 }
const TGT_SHARE: StatDef = { label: 'Target share (of team targets)', num: c(17), den: c(23), pct: true, step: 5 }

const QB: [string, Defs][] = [
  ['Pass', { 'Pass yds': { label: 'Passing yards', num: c(7), step: 10 }, Cmp: { label: 'Completions', num: c(6) }, Att: { label: 'Pass attempts', num: c(5) },
    'Pass TD': { label: 'Passing TDs', num: c(8) }, INT: { label: 'Interceptions', num: c(9) }, Sacks: { label: 'Sacks taken', num: c(10) } }],
  ['Run', RUSH],
  ['Combo', { 'Pass+rush yds': { label: 'Passing + rushing yards', num: c(7, 14), step: 10 }, 'Pass+rush TD': { label: 'Passing + rushing TDs', num: c(8, 15) } }],
  ['Rate', {
    'Cmp%': { label: 'Completion %', num: c(6), den: c(5), pct: true, ...A10 },
    'Y/A': { label: 'Yards per attempt', num: c(7), den: c(5), ...A10 },
    'EPA/db': { label: 'EPA per dropback', num: c(12), den: c(11), digits: 2, step: 0.05, signed: true, minDen: 10, minLabel: '10 dropbacks' },
    'Sack%': { label: 'Sack rate (sacks per dropback)', num: c(10), den: c(11), pct: true, minDen: 10, minLabel: '10 dropbacks' },
    aDOT: { label: 'Average depth of throw (air yards per attempt)', num: c(26), den: [[5, 1], [30, -1]], ...A10 },
    CPOE: { label: 'Completion % over expected (pts)', num: c(27), den: c(28), signed: true, minDen: 10, minLabel: '10 attempts' },
  }],
]
const RB: [string, Defs][] = [
  ['Run', RUSH], ['Catch', RECV],
  ['Combo', { 'Rush+rec yds': { label: 'Rushing + receiving yards', num: c(14, 19), ...Y }, Touches: { label: 'Carries + receptions', num: c(13, 18) },
    'Car+tgt': { label: 'Carries + targets (opportunities)', num: c(13, 17) }, TDs: { label: 'Rushing + receiving TDs', num: c(15, 20) } }],
  ['Rate', {
    YPC: { label: 'Yards per carry', num: c(14), den: c(13), ...C5 },
    'EPA/car': { label: 'EPA per carry (kneel-downs left out)', num: c(16), den: [[13, 1], [29, -1]], digits: 2, step: 0.05, signed: true, ...C5 },
    'Rush%': { label: 'Rush share (of team carries)', num: [[13, 1], [29, -1]], den: c(24), pct: true, step: 5 },
    'Tgt%': TGT_SHARE, 'Snap%': SNAP,
  }],
]
const WR: [string, Defs][] = [
  ['Catch', RECV],
  ['Combo', { 'Rec+rush yds': { label: 'Receiving + rushing yards', num: c(19, 14), ...Y }, TDs: { label: 'Receiving + rushing TDs', num: c(20, 15) },
    'Rush yds': RUSH['Rush yds'] }],
  ['Rate', {
    'Catch%': { label: 'Catch rate (receptions per target)', num: c(18), den: c(17), pct: true, ...T3 },
    'Y/rec': { label: 'Yards per reception', num: c(19), den: c(18), minDen: 2, minLabel: '2 catches' },
    'Y/tgt': { label: 'Yards per target', num: c(19), den: c(17), ...T3 },
    aDOT: { label: 'Average depth of target', num: c(21), den: c(17), ...T3 },
    'EPA/tgt': { label: 'EPA per target', num: c(22), den: c(17), digits: 2, step: 0.05, signed: true, ...T3 },
    'Tgt%': TGT_SHARE,
    'Air%': { label: 'Air-yards share (of team air yards)', num: c(21), den: c(25), pct: true, step: 5 },
    'Snap%': SNAP,
  }],
]

const n = (b: BoxRow, k: number) => Number(b[k] ?? 0)
const m = (v: number) => String(v).replace('-', '−')
function detail(pos: string) {
  return (b: BoxRow) => {
    const out: string[] = []
    if (pos === 'QB' || n(b, 5)) out.push(`${n(b, 6)}/${n(b, 5)} ${m(n(b, 7))} yds`, `${n(b, 8)} TD`, `${n(b, 9)} INT`, `${n(b, 10)} sk`)
    if (n(b, 13)) out.push(`${n(b, 13)} car ${m(n(b, 14))} yds` + (n(b, 15) ? ` ${n(b, 15)} TD` : ''))
    if (pos !== 'QB' || n(b, 17)) out.push(`${n(b, 18)}/${n(b, 17)} tgt ${m(n(b, 19))} yds` + (n(b, 20) ? ` ${n(b, 20)} TD` : ''))
    return out
  }
}

function config(pos: string, through: number): StatLinesConfig {
  const groups = pos === 'QB' ? QB : pos === 'RB' ? RB : WR
  return {
    groups, defaultStat: pos === 'QB' ? 'Pass yds' : pos === 'RB' ? 'Rush+rec yds' : 'Rec yds', topic: 'statlines',
    windows: [8, 4], ranges: [['8', 'Last 8'], ['all', 'Season']], defaultRange: 'all', unit: 'games',
    when: (b) => `Wk ${b[0]}`, slot: (b) => Number(b[0]), through: `Week ${through}`,
    playing: (b) => (n(b, 4) ? n(b, 3) / n(b, 4) : null), playingLabel: 'snap share', playingShort: 'snap',
    unitFor: (s) => (s in RUSH || RUN_RATES.has(s) ? 'rush' : s in RECV || PASS_RATES.has(s) ? 'pass' : pos === 'RB' ? 'rush' : 'pass'),
    playingText: (b) => (n(b, 4) ? `${Math.round((n(b, 3) / n(b, 4)) * 100)}% snaps` : ''),
    detail: detail(pos),
    footer: (rows, whole) => {
      const r = rows.slice(-8), sn = r.reduce((s, b) => s + n(b, 3), 0), ts = r.reduce((s, b) => s + n(b, 4), 0)
      return whole && ts ? ` · Snap share, last ${r.length}: ${Math.round((sn / ts) * 100)}%` : ''
    },
  }
}

export function NflStatLines({ box, pos, more, through, oppRanks, nextOpp }: {
  box: BoxRow[]; pos: string; more: NflMore | null | undefined; through: number; oppRanks?: Record<string, Record<string, number>>; nextOpp?: string | null
}) {
  return <StatLines key={pos} box={box} q={more?.q ?? null} cfg={config(pos, through)} oppRanks={oppRanks} nextOpp={nextOpp} />
}
