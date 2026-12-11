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
  /** share of the game he played (snap share, or minutes / 48): drives the strip and partial-game marks */
  playing: (b: BoxRow) => number | null
  playingLabel: string // "snap share" / "minutes"
  playingShort: string // "snap" / "min": label beside the strip
  /** which defense-rank map a stat is filtered by (NFL: 'pass' or 'rush') */
  unitFor?: (stat: string) => string
  playingText: (b: BoxRow) => string
  /** NBA: team days of rest before the game (-1 unknown) */
  rest?: (b: BoxRow) => number
  /** "Week 14" / "Dec 10": the last game in the data */
  through?: string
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

const median = (xs: number[]) => {
  if (!xs.length) return null
  const a = [...xs].sort((x, y) => x - y), m = Math.floor(a.length / 2)
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2
}
const pctTxt = (x: number, n: number) => (n ? `${Math.round((x / n) * 100)}%` : '—')
/** count lines live on a half so a game can never tie them: 6 → 5.5 ("6 or more"), 6.2 → 6.5 */
const toHalf = (v: number) => Math.max(0.5, Math.ceil(v) - 0.5)

type Loc = '' | 'home' | 'away'
type Tier = '' | 'top' | 'mid' | 'bottom'
type Rest = '' | 'b2b' | '1' | '2'

/** Any box-score stat, combo or rate, for the whole game or one half or quarter:
 *  averages, a game-by-game bar chart, how often a chosen number was reached, and filters for the context of each game. */
export function StatLines({ box, q, cfg, oppRanks: rankMaps, nextOpp }: {
  box: BoxRow[]; q: (number[][] | null)[] | null; cfg: StatLinesConfig
  /** current defense ranks (1 = best): one map, or one per unit (NFL pass / rush), picked by cfg.unitFor */
  oppRanks?: Record<string, number> | Record<string, Record<string, number>>; nextOpp?: string | null
}) {
  const STATS: Record<string, StatDef> = Object.assign({}, ...cfg.groups.map((g) => g[1]))
  const groupOf = (k: string) => (cfg.groups.find((g) => k in g[1]) ?? cfg.groups[0])[0]
  const [stat, setStat] = useState(cfg.defaultStat)
  const [group, setGroup] = useState(groupOf(cfg.defaultStat))
  const [split, setSplit] = useState('G')
  const [range, setRange] = useState(cfg.defaultRange)
  const [lines, setLines] = useState<Record<string, number>>({})
  const [picked, setPicked] = useState<number | null>(null)
  const [loc, setLoc] = useState<Loc>('')
  const [tier, setTier] = useState<Tier>('')
  const [rest, setRest] = useState<Rest>('')
  const [vsOpp, setVsOpp] = useState(false)
  const [full, setFull] = useState(false)
  if (box.length === 0) return null

  const d = STATS[stat] ?? STATS[cfg.defaultStat]
  const idx = new Map<BoxRow, number>(box.map((b, i) => [b, i]))
  const isOT = (b: BoxRow) => { const i = idx.get(b); return i != null && !!q?.[i] && (q[i] as number[][]).length > 4 }
  // rows in box layout for the chosen split: whole game, or the chosen periods summed (games without play-by-play drop out)
  const periods = SPLITS.find((s) => s[0] === split) ?? SPLITS[0]
  const rows: BoxRow[] = split === 'G' || !q ? box : box.flatMap((b, i) => {
    const g = q[i]
    if (!g || !g.length) return []
    const sel = periods[2](g.length).filter((p) => p <= g.length).map((p) => g[p - 1])
    const tot = sel.reduce((a, r) => a.map((x, j) => x + r[j]), new Array(g[0].length).fill(0))
    const row = [b[0], b[1], b[2], ...tot.map((x) => Math.round(x * 100) / 100)]
    idx.set(row, i)
    return [row]
  })
  const orig = (b: BoxRow) => box[idx.get(b) ?? 0]

  // ---- context filters (each game is judged on its whole-game line, whatever the split) ----
  const playShare = box.map((b) => cfg.playing(b)).filter((v): v is number => v != null && v > 0)
  const medPlay = median(playShare) ?? 0
  const partial = (b: BoxRow) => { const v = cfg.playing(orig(b)); return v != null && medPlay > 0 && v < 0.6 * medPlay }
  const unit = cfg.unitFor ? cfg.unitFor(stat) : ''
  const oppRanks = (rankMaps && unit ? (rankMaps as Record<string, Record<string, number>>)[unit] : rankMaps) as Record<string, number> | undefined
  const tierOf = (b: BoxRow) => { const r = oppRanks?.[String(b[1])]; const n = Object.keys(oppRanks ?? {}).length; return r == null ? '' : r <= 10 ? 'top' : r > n - 10 ? 'bottom' : 'mid' }
  const restOf = (b: BoxRow) => { const r = cfg.rest ? cfg.rest(orig(b)) : -1; return r < 0 ? '' : r === 0 ? 'b2b' : r === 1 ? '1' : '2' }
  const tests: [boolean, (b: BoxRow) => boolean][] = [
    [loc !== '', (b) => (loc === 'home') === (Number(b[2]) === 1)],
    [tier !== '', (b) => tierOf(b) === tier],
    [rest !== '', (b) => restOf(b) === rest],
    [vsOpp && !!nextOpp, (b) => b[1] === nextOpp],
    [full, (b) => !partial(b)],
  ]
  const keep = (b: BoxRow) => tests.every(([on, f]) => !on || f(b))
  const filtered = tests.some(([on]) => on)
  const frows = rows.filter(keep)
  // a chip's count respects the other active filters, not its own group
  const nIf = (f: (b: BoxRow) => boolean, own: number) => rows.filter((b) => f(b) && tests.every(([on, t], i) => i === own || !on || t(b))).length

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
  const fv = frows.map(per)
  const valid = fv.filter((v): v is number => v != null)
  const seasonV = value(d, frows), season = seasonV ?? 0
  const base = value(d, rows) ?? 0 // the default number comes from all games, so a filter never moves it
  const digits = d.digits ?? 1
  const step = d.step ?? (d.den ? (d.pct ? 1 : 0.5) : 1)
  const dec = (String(step).split('.')[1] ?? '').length
  const snap = (v: number) => Number((Math.round(v / step) * step).toFixed(dec))
  const fixLine = (v: number) => (d.den ? (d.signed ? snap(v) : Math.max(step, snap(v))) : toHalf(v))
  const line = lines[stat + split] ?? (d.den ? snap(base) : toHalf(Math.floor(base) + 1))
  const fmtLine = (v: number) => { const t = minus(v.toFixed(Math.max(dec, Number.isInteger(v) ? 0 : 1))); return d.pct ? `${t}%` : t }
  const setLine = (v: number) => setLines({ ...lines, [stat + split]: fixLine(v) })
  const [w1, w2] = cfg.windows
  const over = (xs: (number | null)[], at = line) => xs.filter((v) => v != null && v >= at).length
  const counted = (xs: (number | null)[]) => xs.filter((v) => v != null).length
  const hitTxt = (xs: (number | null)[], at = line) => { const c = counted(xs), o = over(xs, at); return { o, c, p: pctTxt(o, c) } }
  // streak over counted games, newest first
  const seq = fv.filter((v): v is number => v != null).map((v) => v >= line)
  let run = 0
  while (run < seq.length && seq[seq.length - 1 - run] === seq[seq.length - 1]) run++
  const games = (k: number) => (k === 1 ? `his last${filtered ? ' matching' : ''} game` : `each of his last ${k}${filtered ? ' matching games' : ''}`)
  const streak = seq.length ? `${seq[seq.length - 1] ? 'At or above' : 'Below'} in ${games(run)}` : ''
  // window tiles and ladder columns only when they hold fewer games than the whole (filtered) set
  const showW1 = frows.length > w1, showW2 = frows.length > w2

  // ---- chart ----
  const n = range === 'all' ? rows.length : Math.min(Number(range), rows.length)
  const shown = rows.slice(-n)
  const cells: (BoxRow | null)[] = []
  shown.forEach((b, i) => {
    if (cfg.slot && i > 0) for (let k = cfg.slot(shown[i - 1]) + 1; k < cfg.slot(b); k++) cells.push(null)
    cells.push(b)
  })
  const sv = cells.map((b) => (b ? per(b) : null))
  const hi = Math.max(...sv.map((v) => v ?? 0), line, season, 0)
  const lo = Math.min(...sv.map((v) => v ?? 0), line, season, 0)
  const span = (hi - lo) * 1.12 || 1
  const H = 150
  const y = (v: number) => H - ((v - lo) / span) * H
  const y0 = y(0)
  const showSeason = Math.abs(season - line) > span * 0.03
  const pb = picked != null ? cells[picked] ?? null : null
  const home = frows.filter((b) => Number(b[2]) === 1), away = frows.filter((b) => Number(b[2]) === 0)
  const inPart = periods[1].startsWith('Q') ? `in ${periods[1]}` : `in the ${periods[1]}`
  const fmtV = (v: number | null) => (v == null ? '—' : d.den ? show(d, v, d.pct ? 0 : digits) : minus(String(Math.round(v * 10) / 10)))
  const lineTxt = fmtLine(line)
  const avgWord = d.den ? 'overall' : 'avg'
  const nThin = frows.filter(thin).length
  const groupDefs = cfg.groups.find((g) => g[0] === group)?.[1] ?? {}
  const med = median(valid)
  const gutL = lo < 0 || showSeason
  const whole = split === 'G'
  const rungs = [-2, -1, 0, 1, 2].map((k) => fixLine(line + k * step)).filter((v, i, a) => a.indexOf(v) === i && (d.signed || v > 0))
  const hits = { a: hitTxt(fv.slice(-w2)), b: hitTxt(fv.slice(-w1)), c: hitTxt(fv) }
  const chip = (on: boolean, label: string, cnt: number, onClick: () => void) =>
    <button key={label} aria-pressed={on} onClick={onClick} disabled={!on && cnt === 0}>{label} <span className="n">{cnt}</span></button>

  return (
    <section className="card">
      <div className="card-head"><h2>Stat lines</h2><InfoButton topic={cfg.topic} /></div>
      <div className="statpick">
        <ChipRow label="Kind of stat" value={group} onChange={pickGroup} options={cfg.groups.map((g) => [g[0], g[0]])} />
        <ChipRow label={`${group} stats`} value={stat} onChange={pickStat} options={Object.keys(groupDefs).filter((k) => whole || !groupDefs[k].fullGame).map((k) => [k, k])} />
        {q && <div className="partseg"><Segmented label="Game or part of game" value={split} onChange={pickSplit} options={SPLITS.map((s) => [s[0], s[0] === 'G' ? 'Game' : s[0]])} /></div>}
        <div className="chips filters" role="group" aria-label="Only games that were">
          {chip(loc === 'home', 'Home', nIf((b) => Number(b[2]) === 1, 0), () => setLoc(loc === 'home' ? '' : 'home'))}
          {chip(loc === 'away', 'Away', nIf((b) => Number(b[2]) === 0, 0), () => setLoc(loc === 'away' ? '' : 'away'))}
          {nextOpp && chip(vsOpp, `vs ${nextOpp}`, nIf((b) => b[1] === nextOpp, 3), () => setVsOpp(!vsOpp))}
          {oppRanks && (['top', 'mid', 'bottom'] as Tier[]).map((t) => chip(tier === t, t === 'top' ? 'vs top-10 D' : t === 'bottom' ? 'vs bottom-10 D' : 'vs mid D', nIf((b) => tierOf(b) === t, 1), () => setTier(tier === t ? '' : t)))}
          {cfg.rest && (['b2b', '1', '2'] as Rest[]).map((r) => chip(rest === r, r === 'b2b' ? 'Back-to-back' : r === '1' ? '1 day rest' : '2+ days rest', nIf((b) => restOf(b) === r, 2), () => setRest(rest === r ? '' : r)))}
          {chip(full, 'No partial games', nIf((b) => !partial(b), 4), () => setFull(!full))}
        </div>
      </div>
      <p className="cap" style={{ marginTop: 6 }}>
        {d.label} · {whole ? 'per game' : periods[1] + (split === '2H' ? ' (incl. OT)' : '')} · {frows.length}{filtered ? ` of ${rows.length}` : ''} {cfg.unit}
        {frows.length < 8 && <> <span className="tag">small sample</span></>}
        {!whole && rows.length < box.length ? ` · ${box.length - rows.length} without play-by-play` : ''}
        {nThin > 0 ? ` · ${nThin} with under ${d.minLabel} not charted` : ''}
        {oppRanks && tier ? ` · tiers use current ${unit ? `${unit} ` : ''}defense ranks` : ''}
        {cfg.through ? ` · through ${cfg.through.replace(' ', '\u00a0')}` : ''}
      </p>

      <div className="kpis">
        <div className="kpi"><div className="k">{filtered ? 'Filtered' : 'Season'}</div><div className="v">{show(d, seasonV, digits)}</div><div className="m">{avgWord}</div></div>
        {showW1 && <div className="kpi"><div className="k">Last {w1}</div><div className="v">{show(d, value(d, frows.slice(-w1)), digits)}</div><div className="m">{avgWord}</div></div>}
        {showW2 && <div className="kpi"><div className="k">Last {w2}</div><div className="v">{show(d, value(d, frows.slice(-w2)), digits)}</div><div className="m">{avgWord}</div></div>}
        {d.den
          ? <div className="kpi"><div className="k">High</div><div className="v">{valid.length ? fmtV(Math.max(...valid)) : '—'}</div><div className="m">low {valid.length ? fmtV(Math.min(...valid)) : '—'}</div></div>
          : <div className="kpi"><div className="k">Median</div><div className="v">{med == null ? '—' : minus(String(Math.round(med * 10) / 10))}</div><div className="m">{valid.length ? `${fmtV(Math.min(...valid))}–${fmtV(Math.max(...valid))}` : ''}</div></div>}
      </div>

      <div className="combo-line">
        <span className="small">At or above</span>
        <button className="iconbtn" aria-label={`Lower the number by ${step}`} onClick={() => setLine(line - step)}>−</button>
        <input type="number" inputMode="decimal" step={step} value={line} aria-label={`${stat} number to check`}
          onChange={(e) => { const v = parseFloat(e.target.value); if (!Number.isNaN(v)) setLines({ ...lines, [stat + split]: v }) }}
          onBlur={() => setLine(line)} />
        <button className="iconbtn" aria-label={`Raise the number by ${step}`} onClick={() => setLine(line + step)}>+</button>
        <span className="grow" />
      </div>
      <p className="take" style={{ fontSize: 15, margin: '4px 0 0' }}>
        {showW1 && <><b className="num">{hits.b.o}</b>/{hits.b.c} last {w1} ({hits.b.p}) · </>}<b className="num">{hits.c.o}</b>/{hits.c.c} {filtered ? 'filtered' : 'season'} ({hits.c.p})
      </p>
      {streak && <p className="small" style={{ margin: '2px 0 0' }}>{streak}</p>}
      <table className="ladder num">
        <thead><tr><th>At or above</th>{showW2 && <th>Last {w2}</th>}{showW1 && <th>Last {w1}</th>}<th>{filtered ? `Filtered (${frows.length})` : 'Season'}</th></tr></thead>
        <tbody>
          {rungs.map((v) => {
            const r = [...(showW2 ? [hitTxt(fv.slice(-w2), v)] : []), ...(showW1 ? [hitTxt(fv.slice(-w1), v)] : []), hitTxt(fv, v)]
            return (
              <tr key={v} className={v === line ? 'on' : ''} onClick={() => setLine(v)}>
                <td><button aria-label={`Use ${fmtLine(v)}`} aria-pressed={v === line}>{fmtLine(v)}</button></td>
                {r.map((h, j) => <td key={j}>{h.o}/{h.c} <span className="small">{h.p}</span></td>)}
              </tr>
            )
          })}
        </tbody>
      </table>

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
        <div className={'cols' + (gutL ? ' gl' : '')} style={{ gap: cells.length > 30 ? 1 : 3 }}>
          {cells.map((b, i) => {
            if (!b) return <span key={'gap' + i} className="gap" aria-hidden="true" />
            const v = sv[i], hit = v != null && v >= line, stub = thin(b), out = !keep(b), part = partial(b)
            const zero = v === 0 && !hit
            const top = v == null || zero ? y0 - 1.5 : Math.min(y(v), y0), h = v == null || zero ? 3 : Math.max(Math.abs(y0 - y(v)), 5)
            return (
              <button key={`${b[0]}-${i}`} aria-pressed={picked === i} onClick={() => setPicked(picked === i ? null : i)}
                aria-label={`${cfg.when(b)} ${b[2] ? 'vs' : '@'} ${b[1]}: ${stub ? `under ${d.minLabel}` : `${fmtV(v)} ${stat}${v == null ? '' : `, ${hit ? 'reached' : 'below'} ${lineTxt}`}`}${part ? ', partial game' : ''}${out ? ', filtered out' : ''}`}>
                <span className={'bar' + (out ? ' out' : (hit ? ' hit' : '') + (v == null ? ' stub' : zero ? ' tick' : '')) + (part && v != null ? ' partial' : '')} style={{ top, height: h }} />
                {cells.length <= 10 && v != null && <span className="v num" style={{ top: Math.max(0, (v >= 0 ? y(v) : y0) - 14) }}>{fmtV(v)}</span>}
              </button>
            )
          })}
        </div>
      </div>
      {whole && (
        <div className={'play-strip' + (gutL ? ' gl' : '')} aria-hidden="true" style={{ gap: cells.length > 30 ? 1 : 3 }}>
          {cells.map((b, i) => { const v = b ? cfg.playing(b) : null; return <span key={i} className={!b ? 'none' : !keep(b) ? 'dim' : ''}><i style={{ height: `${Math.min(1, v ?? 0) * 100}%` }} className={b && partial(b) ? 'partial' : ''} /></span> })}
          <b className="lbl">{cfg.playingShort}</b>
        </div>
      )}
      <div className={'combo-x' + (gutL ? ' gl' : '')}>
        {cells.length <= 10 ? cells.map((b, i) => <span key={i} className={picked === i ? 'on' : ''}>{b ? `${b[2] ? '' : '@'}${b[1]}` : '–'}</span>)
          : shown.length > 0 && <><span>{cfg.when(shown[0])}</span><span style={{ textAlign: 'right' }}>{cfg.when(shown[shown.length - 1])}</span></>}
      </div>
      <div className="small" style={{ marginTop: 8, minHeight: 18 }}>
        {pb ? <>{cfg.when(pb)} {pb[2] ? 'vs' : '@'} {pb[1]}{isOT(pb) ? ' (OT)' : ''}{whole ? '' : `, ${periods[1]}`}: <b className="num">{thin(pb) ? `under ${d.minLabel}` : fmtV(per(pb))}</b> {thin(pb) ? '' : stat}{partial(pb) ? ' · partial game' : ''}<br />
          <span className="num">{[cfg.playingText(orig(pb)), ...cfg.detail(pb)].filter(Boolean).map((t) => t.replace(/ /g, ' ')).join(' · ')}</span></>
          : <>Filled = at or above {lineTxt} · solid line = your number{showSeason ? ' · dashed line = avg' : ''}{whole ? ` · strip = ${cfg.playingLabel} (full = whole game) · hatched = partial game, under 60% of his usual ${cfg.playingShort === 'snap' ? 'snap share' : 'minutes'}` : ''}{filtered ? ' · dashed outline = filtered out' : ''}{cfg.slot ? (whole ? ' · gaps = byes or missed games' : ' · gaps = no game or no play-by-play') : ''} · tap a bar</>}
      </div>
      <p className="meta" style={{ marginTop: 6 }}>
        Home {show(d, value(d, home), digits)} ({home.length} g) · Away {show(d, value(d, away), digits)} ({away.length} g){cfg.footer(frows, whole, inPart)} · past games only
      </p>
    </section>
  )
}
