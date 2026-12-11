import { useState } from 'react'
import { ChipRow, InfoButton, Segmented } from '../ui'

/** One game: [date, opp, home (0/1), minutes, points, rebounds, assists] */
export type BoxRow = [string, string, number, number, number, number, number]

const COMBOS = {
  PRA: { label: 'Pts + Reb + Ast', parts: [4, 5, 6] },
  PR: { label: 'Pts + Reb', parts: [4, 5] },
  PA: { label: 'Pts + Ast', parts: [4, 6] },
  RA: { label: 'Reb + Ast', parts: [5, 6] },
} as const
type Combo = keyof typeof COMBOS
type Range = '10' | '20' | 'all'

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
const short = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

/** Points/rebounds/assists combos: averages, totals, a game-by-game bar chart and how often he reached a chosen number. */
export function ComboCard({ box }: { box: BoxRow[] }) {
  const [combo, setCombo] = useState<Combo>('PRA')
  const [range, setRange] = useState<Range>('20')
  const [lines, setLines] = useState<Partial<Record<Combo, number>>>({})
  const [picked, setPicked] = useState<number | null>(null)
  if (box.length === 0) return null

  const parts = COMBOS[combo].parts
  const val = (b: BoxRow) => parts.reduce((s, k) => s + (b[k] as number), 0)
  const all = box.map(val)
  const season = avg(all)
  const line = lines[combo] ?? Math.floor(season) + 0.5
  const setLine = (v: number) => setLines({ ...lines, [combo]: Math.max(0.5, Math.round(v * 2) / 2) })
  const l5 = avg(all.slice(-5)), l10 = avg(all.slice(-10))
  const n = range === 'all' ? box.length : Math.min(Number(range), box.length)
  const shown = box.slice(-n)
  const sv = shown.map(val)
  const over = (xs: number[]) => xs.filter((v) => v >= line).length
  const home = box.filter((b) => b[2] === 1).map(val), away = box.filter((b) => b[2] === 0).map(val)
  const hi = Math.max(...sv, line, season) * 1.12
  const H = 150
  const y = (v: number) => H - (v / hi) * H
  const p = picked != null && picked < shown.length ? shown[picked] : null
  const hiIdx = sv.indexOf(Math.max(...sv))

  return (
    <section className="card">
      <div className="card-head"><h2>Combo stats</h2><InfoButton topic="nba-combos" /></div>
      <ChipRow label="Combo" value={combo} onChange={(c) => { setCombo(c); setPicked(null) }} options={(Object.keys(COMBOS) as Combo[]).map((c) => [c, c])} />
      <p className="cap" style={{ marginTop: 6 }}>{COMBOS[combo].label} per game · all {box.length} games</p>

      <div className="kpis">
        <div className="kpi"><div className="k">Season</div><div className="v">{season.toFixed(1)}</div><div className="m">avg</div></div>
        <div className="kpi"><div className="k">Last 10</div><div className="v">{l10.toFixed(1)}</div><div className="m">avg</div></div>
        <div className="kpi"><div className="k">Last 5</div><div className="v">{l5.toFixed(1)}</div><div className="m">avg</div></div>
        <div className="kpi"><div className="k">Total</div><div className="v">{all.reduce((a, b) => a + b, 0)}</div><div className="m">high {Math.max(...all)} · low {Math.min(...all)}</div></div>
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
              <button key={b[0] + i} aria-pressed={picked === i} onClick={() => setPicked(picked === i ? null : i)}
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
        {p ? <>{short(p[0])} {p[2] ? 'vs' : '@'} {p[1]} · {p[3]} min: <b className="num">{p[4]}</b> pts · <b className="num">{p[5]}</b> reb · <b className="num">{p[6]}</b> ast = <b className="num">{val(p)}</b> {combo}</>
          : <>Filled = reached {line} · solid line = {line} · dashed = season avg {season.toFixed(1)}{n > 10 ? ` · high ${sv[hiIdx]} (${short(shown[hiIdx][0])})` : ''} · tap a bar</>}
      </div>
      <p className="meta" style={{ marginTop: 6 }}>
        Home {home.length ? avg(home).toFixed(1) : '—'} ({home.length} g) · Away {away.length ? avg(away).toFixed(1) : '—'} ({away.length} g) · Minutes, last 10: {avg(box.slice(-10).map((b) => b[3])).toFixed(1)}
      </p>
    </section>
  )
}
