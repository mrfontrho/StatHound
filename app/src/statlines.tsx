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
  /** a rate needs this much denominator in a game (e.g. 5 carries) to count as a game bar */
  minDen?: number; minLabel?: string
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
  /** NFL: the week of a game, so byes and missed games leave a gap on the axis */
  slot?: (b: BoxRow) => number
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
export const minus = (s: string) => s.replace(/-/g, '−')
const show = (d: StatDef, v: number | null, digits = 1) => (v == null ? '—' : minus(d.pct ? `${v.toFixed(digits)}%` : v.toFixed(digits)))

/** Any box-score stat, combo or rate, for the whole game or one half or quarter:
 *  averages, a game-by-game bar chart and how often a chosen number was reached. */
export function StatLines({ box, q, cfg }: { box: BoxRow[]; q: (number[][] | null)[] | null; cfg: StatLinesConfig }) {
  const STATS: Record<string, StatDef> = Object.assign({}, ...cfg.groups.map((g) => g[1]))
  const groupOf = (k: string) => (cfg.groups.find((g) => k in g[1]) ?? cfg.groups[0])[0]
  const [stat, setStat] = useState(cfg.defaultStat)
  const [group, setGroup] = useState(groupOf(cfg.defaultStat))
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
  const pickGroup = (g: string) => {
    setGroup(g)
    const defs = cfg.groups.find((x) => x[0] === g)?.[1] ?? {}
    if (!(stat in defs)) pickStat(Object.keys(defs).find((k) => split === 'G' || !defs[k].fullGame) ?? stat)
  }
  const pickSplit = (s: string) => { setSplit(s); setPicked(null); if (s !== 'G' && STATS[stat]?.fullGame) { setStat(cfg.defaultStat); setGroup(groupOf(cfg.defaultStat)) } }

  // a game whose rate rests on too few plays (2 carries) is shown as a stub and left out of counts and the high/low
  const thin = (b: BoxRow) => !!(d.den && d.minDen && sumParts([b], d.den) < d.minDen)
  const per = (b: BoxRow) => (thin(b) ? null : value(d, [b]))
  const all = rows.map(per)
  const valid = all.filter((v): v is number => v != null)
  const season = value(d, rows) ?? 0
  const digits = d.digits ?? 1
  const step = d.step ?? (d.pct ? 1 : 0.5)
  const dec = (String(step).split('.')[1] ?? '').length
  const snap = (v: number) => Number((Math.round(v / step) * step).toFixed(dec))
  // counts start half a unit above the season average and keep that .5 as they move, so a game can never tie the number
  const line = lines[stat + split] ?? (d.den ? snap(season) : Math.floor(season) + 0.5)
  const lineStr = minus(line.toFixed(Math.max(dec, Number.isInteger(line) ? 0 : 1)))
  const setLine = (v: number) => setLines({ ...lines, [stat + split]: d.den ? (d.signed ? snap(v) : Math.max(step, snap(v))) : Math.max(0.5, v) })
  const [w1, w2] = cfg.windows
  const n = range === 'all' ? rows.length : Math.min(Number(range), rows.length)
  const shown = rows.slice(-n)
  // chart cells: one per game, plus empty slots for weeks without a game (NFL)
  const cells: (BoxRow | null)[] = []
  shown.forEach((b, i) => {
    if (cfg.slot && i > 0) for (let k = cfg.slot(shown[i - 1]) + 1; k < cfg.slot(b); k++) cells.push(null)
    cells.push(b)
  })
  const sv = cells.map((b) => (b ? per(b) : null))
  const over = (xs: (number | null)[]) => xs.filter((v) => v != null && v >= line).length
  const counted = (xs: (number | null)[]) => xs.filter((v) => v != null).length
  const hi = Math.max(...sv.map((v) => v ?? 0), line, season, 0)
  const lo = Math.min(...sv.map((v) => v ?? 0), line, season, 0)
  const span = (hi - lo) * 1.12 || 1
  const H = 150
  const y = (v: number) => H - ((v - lo) / span) * H
  const y0 = y(0)
  const showSeason = Math.abs(season - line) > span * 0.03
  const pb = picked != null ? cells[picked] ?? null : null
  const home = rows.filter((b) => Number(b[2]) === 1), away = rows.filter((b) => Number(b[2]) === 0)
  const inPart = periods[1].startsWith('Q') ? `in ${periods[1]}` : `in the ${periods[1]}`
  const fmtV = (v: number | null) => (v == null ? '—' : d.den ? show(d, v, d.pct ? 0 : digits) : minus(String(Math.round(v * 10) / 10)))
  const lineTxt = d.pct ? `${lineStr}%` : lineStr
  const avgWord = d.den ? 'overall' : 'avg'
  const nThin = rows.filter(thin).length
  const groupDefs = cfg.groups.find((g) => g[0] === group)?.[1] ?? {}

  return (
    <section className="card">
      <div className="card-head"><h2>Stat lines</h2><InfoButton topic={cfg.topic} /></div>
      <div className="statpick">
        <ChipRow label="Kind of stat" value={group} onChange={pickGroup} options={cfg.groups.map((g) => [g[0], g[0]])} />
        <ChipRow label={`${group} stats`} value={stat} onChange={pickStat} options={Object.keys(groupDefs).filter((k) => split === 'G' || !groupDefs[k].fullGame).map((k) => [k, k])} />
        {q && <div className="partseg"><Segmented label="Game or part of game" value={split} onChange={pickSplit} options={SPLITS.map((s) => [s[0], s[0] === 'G' ? 'Game' : s[0]])} /></div>}
      </div>
      <p className="cap" style={{ marginTop: 6 }}>
        {d.label} · {split === 'G' ? 'per game' : periods[1] + (split === '2H' ? ' (incl. OT)' : '')} · {rows.length} {cfg.unit}
        {split !== 'G' && rows.length < box.length ? ` · ${box.length - rows.length} without play-by-play` : ''}
        {nThin > 0 ? ` · ${nThin} with under ${d.minLabel} not charted` : ''} · past games only
      </p>

      <div className="kpis">
        <div className="kpi"><div className="k">Season</div><div className="v">{show(d, season, digits)}</div><div className="m">{avgWord}</div></div>
        <div className="kpi"><div className="k">Last {w1}</div><div className="v">{show(d, value(d, rows.slice(-w1)), digits)}</div><div className="m">{avgWord}</div></div>
        <div className="kpi"><div className="k">Last {w2}</div><div className="v">{show(d, value(d, rows.slice(-w2)), digits)}</div><div className="m">{avgWord}</div></div>
        {d.den
          ? <div className="kpi"><div className="k">High</div><div className="v">{valid.length ? fmtV(Math.max(...valid)) : '—'}</div><div className="m">low {valid.length ? fmtV(Math.min(...valid)) : '—'}</div></div>
          : <div className="kpi"><div className="k">Total</div><div className="v">{minus(String(Math.round(value(d, rows, false) ?? 0)))}</div><div className="m">{valid.length ? `${fmtV(Math.min(...valid))}–${fmtV(Math.max(...valid))}` : ''}</div></div>}
      </div>

      <div className="combo-line">
        <span className="small">At or above</span>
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
        {showSeason && <span className="lab num avg" style={{ top: Math.max(0, y(season) - 15) }}>avg {show(d, season, digits)}</span>}
        {lo < 0 && <span className="lab num zero" style={{ top: Math.min(H - 14, y0 + 1) }}>0</span>}
        <svg viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" aria-hidden="true">
          {lo < 0 && <line x1="0" x2="100" y1={y0} y2={y0} stroke="var(--muted)" vectorEffect="non-scaling-stroke" />}
          {showSeason && <line x1="0" x2="100" y1={y(season)} y2={y(season)} stroke="var(--muted)" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />}
          <line x1="0" x2="100" y1={y(line)} y2={y(line)} stroke="var(--text)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className={'cols' + (lo < 0 || showSeason ? ' gl' : '')} style={{ gap: cells.length > 30 ? 1 : 3 }}>
          {cells.map((b, i) => {
            if (!b) return <span key={'gap' + i} className="gap" aria-hidden="true" />
            const v = sv[i], hit = v != null && v >= line, stub = thin(b)
            // stubs (too few plays) sit on the zero line, dashed; a true zero that fell short is a flat tick
            const zero = v === 0 && !hit
            const top = v == null || zero ? y0 - 1.5 : Math.min(y(v), y0), h = v == null || zero ? 3 : Math.max(Math.abs(y0 - y(v)), 5)
            return (
              <button key={`${b[0]}-${i}`} aria-pressed={picked === i} onClick={() => setPicked(picked === i ? null : i)}
                aria-label={`${cfg.when(b)} ${b[2] ? 'vs' : '@'} ${b[1]}: ${stub ? `under ${d.minLabel}` : `${fmtV(v)} ${stat}${v == null ? '' : `, ${hit ? 'reached' : 'below'} ${lineTxt}`}`}`}>
                <span className={'bar' + (hit ? ' hit' : '') + (v == null ? ' stub' : zero ? ' tick' : '')} style={{ top, height: h }} />
                {cells.length <= 10 && v != null && <span className="v num" style={{ top: Math.max(0, (v >= 0 ? y(v) : y0) - 14) }}>{fmtV(v)}</span>}
              </button>
            )
          })}
        </div>
      </div>
      <div className={'combo-x' + (lo < 0 || showSeason ? ' gl' : '')}>
        {cells.length <= 10 ? cells.map((b, i) => <span key={i} className={picked === i ? 'on' : ''}>{b ? `${b[2] ? '' : '@'}${b[1]}` : '–'}</span>)
          : shown.length > 0 && <><span>{cfg.when(shown[0])}</span><span style={{ textAlign: 'right' }}>{cfg.when(shown[shown.length - 1])}</span></>}
      </div>
      <div className="small" style={{ marginTop: 8, minHeight: 18 }}>
        {pb ? <>{cfg.when(pb)} {pb[2] ? 'vs' : '@'} {pb[1]}{split !== 'G' ? `, ${periods[1]}` : ''}: <b className="num">{thin(pb) ? `under ${d.minLabel}` : fmtV(per(pb))}</b> {thin(pb) ? '' : stat}<br />
          <span className="num">{cfg.detail(pb).map((t) => t.replace(/ /g, ' ')).join(' · ')}</span></>
          : <>Filled = at or above {lineTxt} · solid line = your number{showSeason ? ' · dashed = season avg' : ''}{cfg.slot ? (split === 'G' ? ' · gaps = byes or missed games' : ' · gaps = no game or no play-by-play') : ''} · tap a bar</>}
      </div>
      <p className="meta" style={{ marginTop: 6 }}>
        Home {show(d, value(d, home), digits)} ({home.length} g) · Away {show(d, value(d, away), digits)} ({away.length} g){cfg.footer(rows, split === 'G', inPart)}
      </p>
    </section>
  )
}
