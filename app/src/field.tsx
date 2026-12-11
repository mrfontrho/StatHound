import { useState } from 'react'
import { SHOT_PARTS } from './court'

/** plays: [gameIndex, kind (0 pass/target, 1 carry), lane, yards, good, td, quarter, int]
 *  pass lanes 0-2 = left, middle, right and yards = air yards; run lanes 0-6 = left end … right end and yards = yards gained. */
const PASS_LANES = ['Left', 'Middle', 'Right']
const RUN_LANES = ['L end', 'L tackle', 'L guard', 'Middle', 'R guard', 'R tackle', 'R end']
const RUN_SHORT = ['LE', 'LT', 'LG', 'Mid', 'RG', 'RT', 'RE']

export function FieldChart({ plays, nGames, who, pos }: { plays: number[][]; nGames: number; who: string; pos: string }) {
  const nPass = plays.filter((p) => p[1] === 0).length, nRun = plays.length - nPass
  const [kind, setKind] = useState<0 | 1>(pos === 'RB' && nRun >= nPass / 2 ? 1 : nPass ? 0 : 1)
  const [range, setRange] = useState('8')
  const [part, setPart] = useState('G')
  const both = nPass >= 5 && nRun >= 5
  const first = range === 'all' ? 0 : Math.max(0, nGames - Number(range))
  const keep = (SHOT_PARTS.find((x) => x[0] === part) ?? SHOT_PARTS[0])[2]
  const sel = plays.filter((p) => p[1] === kind && p[0] >= first && keep(p[6]))
  const isRun = kind === 1
  const lanes = isRun ? RUN_LANES : PASS_LANES
  const passWord = pos === 'QB' ? 'throws' : 'targets'

  // geometry: 60 wide; passes −10…50 air yards at 1 unit per yard, runs −10…30 yards at 1.5
  const W = 60, top = 3, lo = -10, hi = isRun ? 30 : 50, k = isRun ? 1.5 : 1
  const Hf = (hi - lo) * k, H = top + Hf + 7
  const y = (v: number) => top + (hi - Math.min(hi, Math.max(lo, v))) * k
  const lw = W / lanes.length
  const r = sel.length > 250 ? 0.6 : 0.85
  const marks = []
  for (let yd = lo; yd <= hi; yd += 5) {
    marks.push(<line key={'l' + yd} x1={0} x2={W} y1={y(yd)} y2={y(yd)} stroke="var(--line)" strokeWidth={yd % 10 === 0 ? 0.18 : 0.1} />)
    if (yd % 10 === 0 && yd !== 0) marks.push(<text key={'t' + yd} x={0.6} y={y(yd) - 0.5} fontSize="2.2" fill="var(--faint)">{yd > 0 ? yd : `−${-yd}`}</text>)
  }

  const made = sel.filter((p) => p[4] === 1).length
  const deep = sel.filter((p) => p[3] >= 20), deepMade = deep.filter((p) => p[4] === 1).length
  const tds = sel.filter((p) => p[5] === 1).length, ints = sel.filter((p) => p[7] === 1).length
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—')
  const adot = sel.length ? (sel.reduce((s, p) => s + p[3], 0) / sel.length).toFixed(1).replace('-', '−') : '—'
  const ten = sel.filter((p) => p[3] >= 10).length

  return (
    <div>
      <div className="seg-row" style={{ gridTemplateColumns: `repeat(${both ? 3 : 2}, minmax(0, 1fr))` }}>
        <select aria-label="Games" value={range} onChange={(e) => setRange(e.target.value)}>
          <option value="4">Last 4</option><option value="8">Last 8</option><option value="all">Season</option>
        </select>
        <select aria-label="Part of game" value={part} onChange={(e) => setPart(e.target.value)}>
          {SHOT_PARTS.map(([v, l]) => <option key={v} value={v}>{v === 'G' ? 'Full game' : l}</option>)}
        </select>
        {both && (
          <select aria-label="Play type" value={kind} onChange={(e) => setKind(Number(e.target.value) as 0 | 1)}>
            <option value={0}>{pos === 'QB' ? 'Throws' : 'Targets'}</option><option value={1}>Runs</option>
          </select>
        )}
      </div>
      <p className="take" style={{ fontSize: 15, margin: '8px 0 6px' }}>
        {isRun
          ? <><b className="num">{sel.length}</b> carries · <b className="num">{pct(made, sel.length)}</b> successful · {ten} went 10+ yds{tds ? ` · ${tds} TD` : ''}</>
          : <><b className="num">{made}</b>/{sel.length} {pos === 'QB' ? 'completed' : 'caught'} ({pct(made, sel.length)}) · aDOT {adot} · 20+ air yds {deepMade}/{deep.length}{tds ? ` · ${tds} TD` : ''}{ints ? ` · ${ints} INT` : ''}</>}
      </p>
      <svg className="shotcourt" viewBox={`0 0 ${W} ${H}`} role="img"
        aria-label={`${isRun ? 'Run' : 'Pass'} map for ${who}: ${sel.length} ${isRun ? 'carries' : passWord}, ${made} ${isRun ? 'successful' : 'complete'}`}>
        <rect x="0" y="0" width={W} height={H} fill="var(--inset)" />
        <rect x="0" y={y(hi)} width={W} height={y(isRun ? 10 : 20) - y(hi)} fill="var(--text)" opacity="0.035" />
        {marks}
        {lanes.slice(1).map((_, i) => <line key={'v' + i} x1={(i + 1) * lw} x2={(i + 1) * lw} y1={y(hi)} y2={y(lo)} stroke="var(--line2)" strokeWidth="0.12" strokeDasharray="0.8 0.8" />)}
        <line x1="0" x2={W} y1={y(0)} y2={y(0)} stroke="var(--text2)" strokeWidth="0.3" />
        <text x={0.6} y={y(0) + 2.4} fontSize="2.2" fill="var(--text2)">LOS</text>
        <text x={W - 0.6} y={y(hi) + 2.6} fontSize="2.2" textAnchor="end" fill="var(--faint)">{isRun ? '10+ yds' : 'deep: 20+ air yds'}</text>
        {sel.map((p, i) => {
          // integer yards and three lanes stack up: spread repeats across the lane, deterministically
          const jx = ((((i * 37) % 17) / 16) - 0.5) * lw * 0.78, jy = ((((i * 53) % 9) / 8) - 0.5) * 0.5 * k
          const cx = (p[2] + 0.5) * lw + jx, cy = y(p[3]) + jy
          if (p[7] === 1) return <rect key={i} x={cx - r} y={cy - r} width={2 * r} height={2 * r} fill="var(--bad)" stroke="var(--card)" strokeWidth="0.12" />
          return p[4] === 1
            ? <g key={i}><circle cx={cx} cy={cy} r={r} fill="var(--good)" fillOpacity="0.85" stroke="var(--card)" strokeWidth="0.12" />
              {p[5] === 1 && <circle cx={cx} cy={cy} r={r + 0.55} fill="none" stroke="var(--text)" strokeWidth="0.25" />}</g>
            : <path key={i} d={`M${cx - r} ${cy - r} L${cx + r} ${cy + r} M${cx - r} ${cy + r} L${cx + r} ${cy - r}`} stroke="var(--bad)" strokeWidth="0.32" strokeOpacity="0.8" />
        })}
        {(isRun ? RUN_SHORT : PASS_LANES).map((l, i) => <text key={l} x={(i + 0.5) * lw} y={H - 2} fontSize="2.4" textAnchor="middle" fill="var(--text2)">{l}</text>)}
      </svg>
      <div className="lanes" style={{ gridTemplateColumns: `repeat(${lanes.length}, minmax(0, 1fr))` }}>
        {lanes.map((l, i) => {
          const ps = sel.filter((p) => p[2] === i), g = ps.filter((p) => p[4] === 1).length
          return (
            <div key={l} aria-label={`${l}: ${ps.length} ${isRun ? 'carries' : passWord}, ${pct(g, ps.length)} ${isRun ? 'successful' : 'complete'}`}>
              <b className="num">{ps.length}</b><span>{ps.length ? pct(g, ps.length) : '—'}</span>
            </div>
          )
        })}
      </div>
      <div className="note" style={{ marginTop: 6 }}>
        {isRun
          ? <><span style={{ color: 'var(--good)' }}>●</span> successful run · <span style={{ color: 'var(--bad)' }}>×</span> not · ring = TD · up = yards gained (30+ pinned at top) · count and success rate per gap below</>
          : <><span style={{ color: 'var(--good)' }}>●</span> complete · <span style={{ color: 'var(--bad)' }}>×</span> incomplete · <span style={{ color: 'var(--bad)' }}>■</span> INT · ring = TD · up = air yards (how far past the line it was thrown) · throwaways with no direction left out</>}
      </div>
    </div>
  )
}
