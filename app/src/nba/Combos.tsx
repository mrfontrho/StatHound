import { useState } from 'react'
import { ChipRow, InfoButton, Segmented } from '../ui'

/** One game: [date, opp, home (0/1), min, pts, reb, ast, 3pm, 3pa, fgm, fga, ftm, fta, stl, blk, tov] */
export type BoxRow = (string | number)[]

// column indexes into BoxRow; every stat is a sum of one or more columns
const SINGLES = {
  PTS: { label: 'Points', parts: [4] },
  REB: { label: 'Rebounds', parts: [5] },
  AST: { label: 'Assists', parts: [6] },
  '3PM': { label: '3-pointers made', parts: [7] },
  STL: { label: 'Steals', parts: [13] },
  BLK: { label: 'Blocks', parts: [14] },
  TOV: { label: 'Turnovers', parts: [15] },
  MIN: { label: 'Minutes', parts: [3] },
  FGM: { label: 'Field goals made', parts: [9] },
  FGA: { label: 'Field-goal attempts', parts: [10] },
  '3PA': { label: '3-point attempts', parts: [8] },
  FTM: { label: 'Free throws made', parts: [11] },
  FTA: { label: 'Free-throw attempts', parts: [12] },
}
const COMBOS = {
  PRA: { label: 'Pts + Reb + Ast', parts: [4, 5, 6] },
  PR: { label: 'Pts + Reb', parts: [4, 5] },
  PA: { label: 'Pts + Ast', parts: [4, 6] },
  RA: { label: 'Reb + Ast', parts: [5, 6] },
  'STL+BLK': { label: 'Steals + Blocks', parts: [13, 14] },
}
const STATS: Record<string, { label: string; parts: number[] }> = { ...SINGLES, ...COMBOS }
type Combo = string
type Range = '10' | '20' | 'all'

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
const short = (d: string | number) => new Date(String(d) + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

/** Any box-score stat or combo (PRA, PR, PA, RA, steals + blocks): averages, totals, a game-by-game bar chart and how often he reached a chosen number. */
export function ComboCard({ box }: { box: BoxRow[] }) {
  const [combo, setCombo] = useState<Combo>('PRA')
  const [range, setRange] = useState<Range>('20')
  const [lines, setLines] = useState<Partial<Record<Combo, number>>>({})
  const [picked, setPicked] = useState<number | null>(null)
  const pick = (c: string) => { setCombo(c); setPicked(null) }
  if (box.length === 0) return null

  const parts = (STATS[combo] ?? STATS.PRA).parts
  const val = (b: BoxRow) => parts.reduce((s, k) => s + Number(b[k] ?? 0), 0)
  const all = box.map(val)
  const season = avg(all)
  const line = lines[combo] ?? Math.floor(season) + 0.5
  const setLine = (v: number) => setLines({ ...lines, [combo]: Math.max(0.5, Math.round(v * 2) / 2) })
  const l5 = avg(all.slice(-5)), l10 = avg(all.slice(-10))
  const n = range === 'all' ? box.length : Math.min(Number(range), box.length)
  const shown = box.slice(-n)
  const sv = shown.map(val)
  const over = (xs: number[]) => xs.filter((v) => v >= line).length
  const home = box.filter((b) => Number(b[2]) === 1).map(val), away = box.filter((b) => Number(b[2]) === 0).map(val)
  const hi = Math.max(...sv, line, season) * 1.12
  const H = 150
  const y = (v: number) => H - (v / hi) * H
  const p = picked != null && picked < shown.length ? shown[picked] : null
  const hiIdx = sv.indexOf(Math.max(...sv))

  return (
    <section className="card">
      <div className="card-head"><h2>Stat lines</h2><InfoButton topic="nba-combos" /></div>
      <div className="statpick">
        <span className="small">Stat</span>
        <ChipRow label="Single stat" value={combo} onChange={pick} options={Object.keys(SINGLES).map((c) => [c, c])} />
        <span className="small">Combo</span>
        <ChipRow label="Combined stat" value={combo} onChange={pick} options={Object.keys(COMBOS).map((c) => [c, c])} />
      </div>
      <p className="cap" style={{ marginTop: 6 }}>{STATS[combo].label} per game · all {box.length} games</p>

      <div className="kpis">
        <div className="kpi"><div className="k">Season</div><div className="v">{season.toFixed(1)}</div><div className="m">avg</div></div>
        <div className="kpi"><div className="k">Last 10</div><div className="v">{l10.toFixed(1)}</div><div className="m">avg</div></div>
        <div className="kpi"><div className="k">Last 5</div><div className="v">{l5.toFixed(1)}</div><div className="m">avg</div></div>
        <div className="kpi"><div className="k">Total</div><div className="v">{all.reduce((a, b) => a + b, 0)}</div><div className="m">hi {Math.max(...all)} · lo {Math.min(...all)}</div></div>
      </div>

      <div className="combo-line">
        <span className="small">Reached</span>
        <button className="iconbtn" aria-label="Lower the number by 0.5" onClick={() => setLine(line - 0.5)}>−</button>
        <input type="number" inputMode="decimal" step={0.5} min={0.5} value={line} aria-label={`${combo} number to check`}
          onChange={(e) => { const v = parseFloat(e.target.value); if (!Number.isNaN(v)) setLine(v) }} />
        <button className="iconbtn" aria-label="Raise the number by 0.5" onClick={() => setLine(line + 0.5)}>+</button>
        <span className="grow" />
      </div>
      <p className="take" style={{ fontSize: 15, margin: '4px 0 0' }}>
        <b className="num">{over(all.slice(-10))}</b> of last {Math.min(10, all.length)} · <b className="num">{over(all)}</b> of {all.length} this season
      </p>

      <div style={{ marginTop: 12 }}>
        <Segmented label="Games shown" value={range} onChange={(r) => { setRange(r); setPicked(null) }} options={[['10', 'Last 10'], ['20', 'Last 20'], ['all', 'Season']]} />
      </div>
      <div className="combo-bars" style={{ height: H }}>
        <span className="lab num" style={{ top: Math.max(0, y(line) - 15) }}>{line}</span>
        <svg viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <line x1="0" x2="100" y1={y(season)} y2={y(season)} stroke="var(--muted)" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
          <line x1="0" x2="100" y1={y(line)} y2={y(line)} stroke="var(--text)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="cols" style={{ gap: n > 30 ? 1 : 3 }}>
          {shown.map((b, i) => {
            const v = sv[i], hit = v >= line
            return (
              <button key={`${b[0]}-${i}`} aria-pressed={picked === i} onClick={() => setPicked(picked === i ? null : i)}
                aria-label={`${short(b[0])} ${b[2] ? 'vs' : '@'} ${b[1]}: ${v} ${combo}, ${hit ? 'reached' : 'below'} ${line}`}>
                <span className={'bar' + (hit ? ' hit' : '')} style={{ top: y(v), height: Math.max(H - y(v), 2) }} />
                {n <= 10 && <span className="v num" style={{ top: Math.max(0, y(v) - 14) }}>{v}</span>}
              </button>
            )
          })}
        </div>
      </div>
      <div className="combo-x">
        {n <= 10 ? shown.map((b, i) => <span key={i}>{b[2] ? '' : '@'}{b[1]}</span>)
          : <><span>{short(shown[0][0])}</span><span style={{ textAlign: 'right' }}>{short(shown[shown.length - 1][0])}</span></>}
      </div>
      <div className="small" style={{ marginTop: 8, minHeight: 18 }}>
        {p ? <>{short(String(p[0]))} {p[2] ? 'vs' : '@'} {p[1]}: <b className="num">{val(p)}</b> {combo}<br />
          <span className="num">{[`${p[3]} min`, `${p[4]} pts`, `${p[5]} reb`, `${p[6]} ast`, `${p[13] ?? 0} stl`, `${p[14] ?? 0} blk`, `${p[15] ?? 0} tov`,
            `${p[9] ?? '–'}-${p[10] ?? '–'} FG`, `${p[7] ?? '–'}-${p[8] ?? '–'} 3P`, `${p[11] ?? '–'}-${p[12] ?? '–'} FT`].map((t) => t.replace(' ', '\u00a0').replace('-', '\u2011')).join(' · ')}</span></>
          : <>Filled = reached {line} · solid line = {line} · dashed = season avg {season.toFixed(1)}{n > 10 ? ` · high ${sv[hiIdx]} (${short(shown[hiIdx][0])})` : ''} · tap a bar</>}
      </div>
      <p className="meta" style={{ marginTop: 6 }}>
        Home {home.length ? avg(home).toFixed(1) : '—'} ({home.length} g) · Away {away.length ? avg(away).toFixed(1) : '—'} ({away.length} g) · Minutes, last 10: {avg(box.slice(-10).map((b) => Number(b[3]))).toFixed(1)}
      </p>
    </section>
  )
}
