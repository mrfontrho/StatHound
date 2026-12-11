import { useState } from 'react'
import { ChipRow, InfoButton, Segmented } from './ui'

/** One game's box line. Columns 0-2 are always [date or week, opponent, home (0/1)]; the rest are league-specific counts. */
export type BoxRow = (string | number)[]

// A stat is sum(num) for counts, or sum(num) / sum(den) * scale for rates (ratio-of-sums, so windows are honest).
export type Part = [number, number] // [column, weight]
export interface StatDef {
  label: string; num: Part[]; den?: Part[]; scale?: number; pct?: boolean
  /** needs whole-game data (snaps, usage): hidden for halves and quarters */
  fullGame?: boolean
  /** decimals for rates (default 1); step of the − / + buttons */
  digits?: number; step?: number
  /** a signed rate (EPA, CPOE): the "reached" number can be below zero */
  signed?: boolean
}
export const cols = (...k: number[]): Part[] => k.map((x) => [x, 1])

export interface StatLinesConfig {
  /** chip rows: [row label, stats] */
  groups: [string, Record<string, StatDef>][]
  defaultStat: string
  topic: string
  /** windows for the KPI tiles, most recent last, e.g. [10, 5] */
  windows: [number, number]
  ranges: [string, string][]
  defaultRange: string
  /** how one game is named on the x-axis and in the tap detail */
  when: (b: BoxRow) => string
  /** the tapped game's full line */
  detail: (b: BoxRow) => string[]
  /** footer context, e.g. minutes or snap share over the first window */
  footer: (rows: BoxRow[], whole: boolean, part: string) => string
  unit: string // "games"
}

export const SPLITS: [string, string, (n: number) => number[]][] = [
  ['G', 'Game', (n) => Array.from({ length: n }, (_, i) => i + 1)],
  ['1H', '1st half', () => [1, 2]],
  ['2H', '2nd half', (n) => Array.from({ length: n - 2 }, (_, i) => i + 3)], // includes overtime
  ['Q1', 'Q1', () => [1]], ['Q2', 'Q2', () => [2]], ['Q3', 'Q3', () => [3]], ['Q4', 'Q4', () => [4]],
]

const sumParts = (rows: BoxRow[], parts: Part[]) => rows.reduce((s, b) => s + parts.reduce((t, [k, w]) => t + Number(b[k] ?? 0) * w, 0), 0)
/** Value of a stat over a set of games: a count total (divided by games for an average) or a ratio-of-sums rate. */
export function value(d: StatDef, rows: BoxRow[], perGame = true): number | null {
  if (!rows.length) return null
  const num = sumParts(rows, d.num)
  if (!d.den) return perGame ? num / rows.length : num
  const den = sumParts(rows, d.den)
  return den > 0 ? (num / den) * (d.scale ?? 1) * (d.pct ? 100 : 1) : null
}
const minus = (s: string) => s.replace('-', '−')
const show = (d: StatDef, v: number | null, digits = 1) => (v == null ? '—' : minus(d.pct ? `${v.toFixed(digits)}%` : v.toFixed(digits)))

/** Any box-score stat, combo or rate, for the whole game or one half or quarter:
 *  averages, a game-by-game bar chart and how often a chosen number was reached. */
export function StatLines({ box, q, cfg }: { box: BoxRow[]; q: (number[][] | null)[] | null; cfg: StatLinesConfig }) {
  const STATS: Record<string, StatDef> = Object.assign({}, ...cfg.groups.map((g) => g[1]))
  const [stat, setStat] = useState(cfg.defaultStat)
  const [split, setSplit] = useState('G')
  const [range, setRange] = useState(cfg.defaultRange)
  const [lines, setLines] = useState<Record<string, number>>({})
  const [picked, setPicked] = useState<number | null>(null)
  if (box.length === 0) return null

  const d = STATS[stat] ?? STATS[cfg.defaultStat]
  // rows in box layout for the chosen split: whole game, or the chosen periods summed (games without play-by-play drop out)
  const periods = SPLITS.find((s) => s[0] === split) ?? SPLITS[0]
  const rows: BoxRow[] = split === 'G' || !q ? box : box.flatMap((b, i) => {
    const g = q[i]
    if (!g || !g.length) return []
    const sel = periods[2](g.length).filter((p) => p <= g.length).map((p) => g[p - 1])
    const tot = sel.reduce((a, r) => a.map((x, j) => x + r[j]), new Array(g[0].length).fill(0))
    return [[b[0], b[1], b[2], ...tot.map((x) => Math.round(x * 100) / 100)]]
  })
  const pickStat = (s: string) => { setStat(s); setPicked(null) }
  const pickSplit = (s: string) => { setSplit(s); setPicked(null); if (s !== 'G' && STATS[stat]?.fullGame) setStat(cfg.defaultStat) }

  const per = (b: BoxRow) => value(d, [b])
  const all = rows.map(per)
  const valid = all.filter((v): v is number => v != null)
  const season = value(d, rows) ?? 0
  const digits = d.digits ?? 1
  const step = d.step ?? (d.pct ? 1 : 0.5)
  const dec = (String(step).split('.')[1] ?? '').length
  const snap = (v: number) => Number((Math.round(v / step) * step).toFixed(dec))
  // default number: the season figure, nudged half a step off so a game can't land exactly on it
  const line = lines[stat + split] ?? (d.den ? snap(season) : Math.floor(season) + 0.5)
  const lineStr = minus(line.toFixed(Math.max(dec, Number.isInteger(line) ? 0 : 1)))
  const setLine = (v: number) => setLines({ ...lines, [stat + split]: d.signed ? snap(v) : Math.max(step, snap(v)) })
  const [w1, w2] = cfg.windows
  const n = range === 'all' ? rows.length : Math.min(Number(range), rows.length)
  const shown = rows.slice(-n)
  const sv = shown.map(per)
  const over = (xs: (number | null)[]) => xs.filter((v) => v != null && v >= line).length
  const counted = (xs: (number | null)[]) => xs.filter((v) => v != null).length
  const hi = Math.max(...sv.map((v) => v ?? 0), line, season, 0)
  const lo = Math.min(...sv.map((v) => v ?? 0), line, season, 0)
  const span = (hi - lo) * 1.12 || 1
  const H = 150
  const y = (v: number) => H - ((v - lo) / span) * H
  const y0 = y(0)
  const p = picked != null && picked < shown.length ? shown[picked] : null
  const home = rows.filter((b) => Number(b[2]) === 1), away = rows.filter((b) => Number(b[2]) === 0)
  const inPart = periods[1].startsWith('Q') ? `in ${periods[1]}` : `in the ${periods[1]}`
  const splitName = periods[1] === 'Game' ? 'per game' : inPart
  const fmtV = (v: number | null) => (v == null ? '—' : d.den ? show(d, v, d.pct ? 0 : digits) : minus(String(Math.round(v * 10) / 10)))
  const lineTxt = d.pct ? `${lineStr}%` : lineStr
  const avgWord = d.den ? 'overall' : 'avg'

  return (
    <section className="card">
      <div className="card-head"><h2>Stat lines</h2><InfoButton topic={cfg.topic} /></div>
      <div className="statpick">
        {cfg.groups.map(([label, defs]) => (
          <span key={label} style={{ display: 'contents' }}>
            <span className="small">{label}</span>
            <ChipRow label={label} value={stat} onChange={pickStat} options={Object.keys(defs).filter((k) => split === 'G' || !defs[k].fullGame).map((k) => [k, k])} />
          </span>
        ))}
        <span className="small">Part</span>
        <ChipRow label="Game or part of game" value={split} onChange={pickSplit} options={(q ? SPLITS : SPLITS.slice(0, 1)).map((s) => [s[0], s[1]])} />
      </div>
      <p className="cap" style={{ marginTop: 6 }}>
        {d.label} {splitName} · {rows.length} {cfg.unit}{d.den ? ' · rates are totals over the games, not an average of games' : ''}
        {split === '2H' ? ' · 2nd half includes overtime' : ''}{split !== 'G' && rows.length < box.length ? ` · ${box.length - rows.length} without play-by-play` : ''}
      </p>

      <div className="kpis">
        <div className="kpi"><div className="k">Season</div><div className="v">{show(d, season, digits)}</div><div className="m">{avgWord}</div></div>
        <div className="kpi"><div className="k">Last {w1}</div><div className="v">{show(d, value(d, rows.slice(-w1)), digits)}</div><div className="m">{avgWord}</div></div>
        <div className="kpi"><div className="k">Last {w2}</div><div className="v">{show(d, value(d, rows.slice(-w2)), digits)}</div><div className="m">{avgWord}</div></div>
        {d.den
          ? <div className="kpi"><div className="k">Range</div><div className="v">{valid.length ? fmtV(Math.max(...valid)) : '—'}</div><div className="m">best · worst {valid.length ? fmtV(Math.min(...valid)) : '—'}</div></div>
          : <div className="kpi"><div className="k">Total</div><div className="v">{Math.round(value(d, rows, false) ?? 0)}</div><div className="m">hi {fmtV(Math.max(...valid))} · lo {fmtV(Math.min(...valid))}</div></div>}
      </div>

      <div className="combo-line">
        <span className="small">Reached</span>
        <button className="iconbtn" aria-label={`Lower the number by ${step}`} onClick={() => setLine(line - step)}>−</button>
        <input type="number" inputMode="decimal" step={step} value={line} aria-label={`${stat} number to check`}
          onChange={(e) => { const v = parseFloat(e.target.value); if (!Number.isNaN(v)) setLines({ ...lines, [stat + split]: v }) }} />
        <button className="iconbtn" aria-label={`Raise the number by ${step}`} onClick={() => setLine(line + step)}>+</button>
        <span className="grow" />
      </div>
      <p className="take" style={{ fontSize: 15, margin: '4px 0 0' }}>
        <b className="num">{over(all.slice(-w1))}</b> of last {counted(all.slice(-w1))} · <b className="num">{over(all)}</b> of {counted(all)} this season
      </p>

      <div style={{ marginTop: 12 }}>
        <Segmented label="Games shown" value={range} onChange={(r) => { setRange(r); setPicked(null) }} options={cfg.ranges} />
      </div>
      <div className="combo-bars" style={{ height: H }}>
        <span className="lab num" style={{ top: Math.max(0, y(line) - 15) }}>{lineTxt}</span>
        <svg viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" aria-hidden="true">
          {lo < 0 && <line x1="0" x2="100" y1={y0} y2={y0} stroke="var(--line2)" vectorEffect="non-scaling-stroke" />}
          <line x1="0" x2="100" y1={y(season)} y2={y(season)} stroke="var(--muted)" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
          <line x1="0" x2="100" y1={y(line)} y2={y(line)} stroke="var(--text)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="cols" style={{ gap: n > 30 ? 1 : 3 }}>
          {shown.map((b, i) => {
            const v = sv[i], hit = v != null && v >= line
            const top = v == null ? 0 : Math.min(y(v), y0), h = v == null ? 0 : Math.max(Math.abs(y0 - y(v)), 2)
            return (
              <button key={`${b[0]}-${i}`} aria-pressed={picked === i} onClick={() => setPicked(picked === i ? null : i)}
                aria-label={`${cfg.when(b)} ${b[2] ? 'vs' : '@'} ${b[1]}: ${fmtV(v)} ${stat}${v == null ? '' : `, ${hit ? 'reached' : 'below'} ${lineTxt}`}`}>
                {v != null && <span className={'bar' + (hit ? ' hit' : '')} style={{ top, height: h }} />}
                {n <= 10 && v != null && <span className="v num" style={{ top: Math.max(0, (v >= 0 ? y(v) : y0) - 14) }}>{fmtV(v)}</span>}
              </button>
            )
          })}
        </div>
      </div>
      <div className="combo-x">
        {n <= 10 ? shown.map((b, i) => <span key={i}>{b[2] ? '' : '@'}{b[1]}</span>)
          : shown.length > 0 && <><span>{cfg.when(shown[0])}</span><span style={{ textAlign: 'right' }}>{cfg.when(shown[shown.length - 1])}</span></>}
      </div>
      <div className="small" style={{ marginTop: 8, minHeight: 18 }}>
        {p ? <>{cfg.when(p)} {p[2] ? 'vs' : '@'} {p[1]}{split !== 'G' ? `, ${periods[1]}` : ''}: <b className="num">{fmtV(per(p))}</b> {stat}<br />
          <span className="num">{cfg.detail(p).map((t) => t.replace(' ', ' ').replace('-', '‑')).join(' · ')}</span></>
          : <>Filled = reached {lineTxt} · solid line = your number · dashed = season {show(d, season, digits)} · tap a bar</>}
      </div>
      <p className="meta" style={{ marginTop: 6 }}>
        Home {show(d, value(d, home), digits)} ({home.length} g) · Away {show(d, value(d, away), digits)} ({away.length} g){cfg.footer(rows, split === 'G', inPart)}
      </p>
    </section>
  )
}
