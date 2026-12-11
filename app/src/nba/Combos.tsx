import { useState } from 'react'
import { useData } from '../lib'
import { ChipRow, InfoButton, Segmented } from '../ui'

/** One game: [date, opp, home (0/1), min, pts, reb, ast, 3pm, 3pa, fgm, fga, ftm, fta, stl, blk, tov, usg_num, usg_den] */
export type BoxRow = (string | number)[]
/** Second file: per-game quarter lines ([min, pts, reb, ast, 3pm, 3pa, fgm, fga, ftm, fta, stl, blk, tov] per period) and shots. */
export interface PlayerMore { q: (number[][] | null)[]; shots: number[][] }

// A stat is sum(num) for counts, or sum(num) / sum(den) * scale for rates (ratio-of-sums, so windows are honest).
type Part = [number, number] // [column, weight]
interface Def { label: string; num: Part[]; den?: Part[]; scale?: number; pct?: boolean; fullGame?: boolean }
const c = (...cols: number[]): Part[] => cols.map((k) => [k, 1])

const SINGLES: Record<string, Def> = {
  PTS: { label: 'Points', num: c(4) }, REB: { label: 'Rebounds', num: c(5) }, AST: { label: 'Assists', num: c(6) },
  '3PM': { label: '3-pointers made', num: c(7) }, STL: { label: 'Steals', num: c(13) }, BLK: { label: 'Blocks', num: c(14) },
  TOV: { label: 'Turnovers', num: c(15) }, MIN: { label: 'Minutes', num: c(3) }, FGM: { label: 'Field goals made', num: c(9) },
  FGA: { label: 'Field-goal attempts', num: c(10) }, '3PA': { label: '3-point attempts', num: c(8) },
  FTM: { label: 'Free throws made', num: c(11) }, FTA: { label: 'Free-throw attempts', num: c(12) },
}
const COMBOS: Record<string, Def> = {
  PRA: { label: 'Pts + Reb + Ast', num: c(4, 5, 6) }, PR: { label: 'Pts + Reb', num: c(4, 5) }, PA: { label: 'Pts + Ast', num: c(4, 6) },
  RA: { label: 'Reb + Ast', num: c(5, 6) }, 'STL+BLK': { label: 'Steals + Blocks', num: c(13, 14) },
}
const RATES: Record<string, Def> = {
  'TS%': { label: 'True shooting %', num: c(4), den: [[10, 2], [12, 0.88]], pct: true },
  'FG%': { label: 'Field-goal %', num: c(9), den: c(10), pct: true },
  '3P%': { label: '3-point %', num: c(7), den: c(8), pct: true },
  'FT%': { label: 'Free-throw %', num: c(11), den: c(12), pct: true },
  'USG%': { label: 'Usage rate', num: c(16), den: c(17), pct: true, fullGame: true },
  'PTS/36': { label: 'Points per 36 minutes', num: [[4, 36]], den: c(3) },
  '3PA/36': { label: '3-point attempts per 36', num: [[8, 36]], den: c(3) },
}
const STATS: Record<string, Def> = { ...SINGLES, ...COMBOS, ...RATES }

const SPLITS: [string, string, (n: number) => number[]][] = [
  ['G', 'Game', (n) => Array.from({ length: n }, (_, i) => i + 1)],
  ['1H', '1st half', () => [1, 2]],
  ['2H', '2nd half', (n) => Array.from({ length: n - 2 }, (_, i) => i + 3)], // includes overtime
  ['Q1', 'Q1', () => [1]], ['Q2', 'Q2', () => [2]], ['Q3', 'Q3', () => [3]], ['Q4', 'Q4', () => [4]],
]
type Range = '10' | '20' | 'all'

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
const short = (d: string | number) => new Date(String(d) + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const sumParts = (rows: BoxRow[], parts: Part[]) => rows.reduce((s, b) => s + parts.reduce((t, [k, w]) => t + Number(b[k] ?? 0) * w, 0), 0)
/** Value of a stat over a set of games: a count total (divided by games for an average) or a ratio-of-sums rate. */
function value(d: Def, rows: BoxRow[], perGame = true): number | null {
  if (!rows.length) return null
  const num = sumParts(rows, d.num)
  if (!d.den) return perGame ? num / rows.length : num
  const den = sumParts(rows, d.den)
  return den > 0 ? (num / den) * (d.scale ?? 1) * (d.pct ? 100 : 1) : null
}
const show = (d: Def, v: number | null, digits = 1) => (v == null ? '—' : d.pct ? `${v.toFixed(digits)}%` : v.toFixed(digits))

/** Any box-score stat, combo (PRA, PR, PA, RA, steals + blocks) or rate, for the whole game or one half or quarter:
 *  averages, a game-by-game bar chart and how often he reached a chosen number. */
export function ComboCard({ box, id }: { box: BoxRow[]; id: string }) {
  const { data: more } = useData<PlayerMore>(`nba/player/more/${id}.json`)
  const [stat, setStat] = useState('PRA')
  const [split, setSplit] = useState('G')
  const [range, setRange] = useState<Range>('20')
  const [lines, setLines] = useState<Record<string, number>>({})
  const [picked, setPicked] = useState<number | null>(null)
  if (box.length === 0) return null

  const d = STATS[stat] ?? STATS.PRA
  // rows in box layout for the chosen split: whole game, or the chosen periods summed (games without play-by-play drop out)
  const periods = SPLITS.find((s) => s[0] === split) ?? SPLITS[0]
  const rows: BoxRow[] = split === 'G' || !more ? box : box.flatMap((b, i) => {
    const q = more.q[i]
    if (!q) return []
    const sel = periods[2](q.length).filter((p) => p <= q.length).map((p) => q[p - 1])
    const tot = sel.reduce((a, r) => a.map((x, j) => x + r[j]), new Array(13).fill(0))
    return [[b[0], b[1], b[2], ...tot.map((x, j) => (j === 0 ? Math.round(x * 10) / 10 : x))]]
  })
  const pickStat = (s: string) => { setStat(s); setPicked(null) }
  const pickSplit = (s: string) => { setSplit(s); setPicked(null); if (s !== 'G' && STATS[stat]?.fullGame) setStat('PTS') }

  const per = (b: BoxRow) => value(d, [b])
  const all = rows.map(per)
  const valid = all.filter((v): v is number => v != null)
  const season = value(d, rows) ?? 0
  const step = d.pct ? 1 : 0.5
  const line = lines[stat + split] ?? (d.pct ? Math.round(season) : Math.floor(season) + 0.5)
  const setLine = (v: number) => setLines({ ...lines, [stat + split]: Math.max(step, Math.round(v / step) * step) })
  const n = range === 'all' ? rows.length : Math.min(Number(range), rows.length)
  const shown = rows.slice(-n)
  const sv = shown.map(per)
  const over = (xs: (number | null)[]) => xs.filter((v) => v != null && v >= line).length
  const counted = (xs: (number | null)[]) => xs.filter((v) => v != null).length
  const hi = Math.max(...sv.map((v) => v ?? 0), line, season) * 1.12 || 1
  const H = 150
  const y = (v: number) => H - (v / hi) * H
  const p = picked != null && picked < shown.length ? shown[picked] : null
  const home = rows.filter((b) => Number(b[2]) === 1), away = rows.filter((b) => Number(b[2]) === 0)
  const inPart = periods[1].startsWith('Q') ? `in ${periods[1]}` : `in the ${periods[1]}`
  const splitName = periods[1] === 'Game' ? 'per game' : inPart
  const digits = d.pct ? 1 : 1
  const fmtV = (v: number | null) => (v == null ? '—' : d.den ? show(d, v, d.pct ? 0 : 1) : String(Math.round(v * 10) / 10))

  return (
    <section className="card">
      <div className="card-head"><h2>Stat lines</h2><InfoButton topic="nba-combos" /></div>
      <div className="statpick">
        <span className="small">Stat</span>
        <ChipRow label="Single stat" value={stat} onChange={pickStat} options={Object.keys(SINGLES).map((k) => [k, k])} />
        <span className="small">Combo</span>
        <ChipRow label="Combined stat" value={stat} onChange={pickStat} options={Object.keys(COMBOS).map((k) => [k, k])} />
        <span className="small">Rate</span>
        <ChipRow label="Rate stat" value={stat} onChange={pickStat} options={Object.keys(RATES).filter((k) => split === 'G' || !RATES[k].fullGame).map((k) => [k, k])} />
        <span className="small">Part</span>
        <ChipRow label="Game or part of game" value={split} onChange={pickSplit} options={(more ? SPLITS : SPLITS.slice(0, 1)).map((s) => [s[0], s[1]])} />
      </div>
      <p className="cap" style={{ marginTop: 6 }}>
        {d.label} {splitName} · {rows.length} games{d.den ? ' · rates are totals over the games, not an average of games' : ''}
        {split === '2H' ? ' · 2nd half includes overtime' : ''}{split !== 'G' && rows.length < box.length ? ` · ${box.length - rows.length} without play-by-play` : ''}
      </p>

      <div className="kpis">
        <div className="kpi"><div className="k">Season</div><div className="v">{show(d, season, digits)}</div><div className="m">{d.den ? 'overall' : 'avg'}</div></div>
        <div className="kpi"><div className="k">Last 10</div><div className="v">{show(d, value(d, rows.slice(-10)), digits)}</div><div className="m">{d.den ? 'overall' : 'avg'}</div></div>
        <div className="kpi"><div className="k">Last 5</div><div className="v">{show(d, value(d, rows.slice(-5)), digits)}</div><div className="m">{d.den ? 'overall' : 'avg'}</div></div>
        {d.den
          ? <div className="kpi"><div className="k">Range</div><div className="v">{valid.length ? fmtV(Math.max(...valid)) : '—'}</div><div className="m">best · worst {valid.length ? fmtV(Math.min(...valid)) : '—'}</div></div>
          : <div className="kpi"><div className="k">Total</div><div className="v">{Math.round(value(d, rows, false) ?? 0)}</div><div className="m">hi {fmtV(Math.max(...valid))} · lo {fmtV(Math.min(...valid))}</div></div>}
      </div>

      <div className="combo-line">
        <span className="small">Reached</span>
        <button className="iconbtn" aria-label={`Lower the number by ${step}`} onClick={() => setLine(line - step)}>−</button>
        <input type="number" inputMode="decimal" step={step} min={step} value={line} aria-label={`${stat} number to check`}
          onChange={(e) => { const v = parseFloat(e.target.value); if (!Number.isNaN(v)) setLine(v) }} />
        <button className="iconbtn" aria-label={`Raise the number by ${step}`} onClick={() => setLine(line + step)}>+</button>
        <span className="grow" />
      </div>
      <p className="take" style={{ fontSize: 15, margin: '4px 0 0' }}>
        <b className="num">{over(all.slice(-10))}</b> of last {counted(all.slice(-10))} · <b className="num">{over(all)}</b> of {counted(all)} this season
      </p>

      <div style={{ marginTop: 12 }}>
        <Segmented label="Games shown" value={range} onChange={(r) => { setRange(r); setPicked(null) }} options={[['10', 'Last 10'], ['20', 'Last 20'], ['all', 'Season']]} />
      </div>
      <div className="combo-bars" style={{ height: H }}>
        <span className="lab num" style={{ top: Math.max(0, y(line) - 15) }}>{d.pct ? `${line}%` : line}</span>
        <svg viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <line x1="0" x2="100" y1={y(season)} y2={y(season)} stroke="var(--muted)" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
          <line x1="0" x2="100" y1={y(line)} y2={y(line)} stroke="var(--text)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="cols" style={{ gap: n > 30 ? 1 : 3 }}>
          {shown.map((b, i) => {
            const v = sv[i], hit = v != null && v >= line
            return (
              <button key={`${b[0]}-${i}`} aria-pressed={picked === i} onClick={() => setPicked(picked === i ? null : i)}
                aria-label={`${short(b[0])} ${b[2] ? 'vs' : '@'} ${b[1]}: ${fmtV(v)} ${stat}${v == null ? '' : `, ${hit ? 'reached' : 'below'} ${line}`}`}>
                {v != null && <span className={'bar' + (hit ? ' hit' : '')} style={{ top: y(v), height: Math.max(H - y(v), 2) }} />}
                {n <= 10 && <span className="v num" style={{ top: Math.max(0, y(v ?? 0) - 14) }}>{fmtV(v)}</span>}
              </button>
            )
          })}
        </div>
      </div>
      <div className="combo-x">
        {n <= 10 ? shown.map((b, i) => <span key={i}>{b[2] ? '' : '@'}{b[1]}</span>)
          : shown.length > 0 && <><span>{short(shown[0][0])}</span><span style={{ textAlign: 'right' }}>{short(shown[shown.length - 1][0])}</span></>}
      </div>
      <div className="small" style={{ marginTop: 8, minHeight: 18 }}>
        {p ? <>{short(String(p[0]))} {p[2] ? 'vs' : '@'} {p[1]}{split !== 'G' ? `, ${periods[1]}` : ''}: <b className="num">{fmtV(per(p))}</b> {stat}<br />
          <span className="num">{[`${p[3]} min`, `${p[4]} pts`, `${p[5]} reb`, `${p[6]} ast`, `${p[13] ?? 0} stl`, `${p[14] ?? 0} blk`, `${p[15] ?? 0} tov`,
            `${p[9] ?? '–'}-${p[10] ?? '–'} FG`, `${p[7] ?? '–'}-${p[8] ?? '–'} 3P`, `${p[11] ?? '–'}-${p[12] ?? '–'} FT`].map((t) => t.replace(' ', ' ').replace('-', '‑')).join(' · ')}</span></>
          : <>Filled = reached {d.pct ? `${line}%` : line} · solid line = your number · dashed = season {show(d, season, digits)} · tap a bar</>}
      </div>
      <p className="meta" style={{ marginTop: 6 }}>
        Home {show(d, value(d, home), digits)} ({home.length} g) · Away {show(d, value(d, away), digits)} ({away.length} g) · Minutes{split !== 'G' ? ` ${inPart}` : ''}, last 10: {avg(rows.slice(-10).map((b) => Number(b[3]))).toFixed(1)}
      </p>
    </section>
  )
}
