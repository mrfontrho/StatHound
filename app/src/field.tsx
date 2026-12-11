import { useState } from 'react'
import { SHOT_PARTS } from './court'
import { minus } from './statlines'

/** plays: [gameIndex, kind (0 pass/target, 1 carry), lane, yards, good, td, quarter, int, scramble]
 *  pass lanes 0-2 = left, middle, right and yards = air yards; run lanes 0-6 = left end … right end and yards = yards gained. */
const PASS_LANES = ['Left', 'Middle', 'Right']
const RUN_LANES = ['Left end', 'Left tackle', 'Left guard', 'Middle', 'Right guard', 'Right tackle', 'Right end']
const RUN_SHORT = ['LE', 'LT', 'LG', 'Mid', 'RG', 'RT', 'RE']

export function FieldChart({ plays, box, who, pos }: { plays: number[][]; box: (string | number)[][]; who: string; pos: string }) {
  const nGames = box.length
  const nPass = plays.filter((p) => p[1] === 0).length, nRun = plays.length - nPass
  const nScr = plays.filter((p) => p[1] === 1 && p[8] === 1).length
  // 0 = throws/targets, 1 = designed runs, 2 = QB scrambles (broken plays, kept apart from designed runs)
  const [kind, setKind] = useState<0 | 1 | 2>(pos === 'RB' && nRun >= nPass / 2 ? 1 : nPass ? 0 : 1)
  const [range, setRange] = useState(pos === 'QB' ? '4' : '8')
  const [part, setPart] = useState('G')
  const both = nPass >= 5 && nRun - nScr >= 5, scrOpt = nScr >= 5
  const first = range === 'all' ? 0 : Math.max(0, nGames - Number(range))
  const games = nGames - first
  const keep = (SHOT_PARTS.find((x) => x[0] === part) ?? SHOT_PARTS[0])[2]
  const ofKind = (p: number[]) => (kind === 0 ? p[1] === 0 : p[1] === 1 && (p[8] === 1) === (kind === 2))
  const sel = plays.filter((p) => ofKind(p) && p[0] >= first && keep(p[6]))
  const isRun = kind !== 0
  const lanes = isRun ? RUN_LANES : PASS_LANES
  const passWord = pos === 'QB' ? 'throws' : 'targets'
  // all plays of this kind in the box score over the same games, to say how many had a charted direction
  const col = isRun ? 13 : pos === 'QB' ? 5 : 17
  // box carries mix designed runs and scrambles, so the charted-direction line is shown only where they don't mix
  const boxTotal = isRun && nScr ? 0 : box.slice(first).reduce((s, b) => s + Number(b[col] ?? 0), 0)

  // geometry: one scale for every map (1.2 units per yard); the top follows the data, so short-area players get a short map
  const ys = sel.map((p) => p[3]).sort((a, b) => a - b)
  const p98 = ys.length ? ys[Math.min(ys.length - 1, Math.floor(ys.length * 0.98))] : 10
  const lo = -10, hi = Math.min(isRun ? 30 : 50, Math.max(20, Math.ceil((p98 + 5) / 10) * 10)), k = 1.2
  const L = 6, W = 66, FW = W - L, top = 2
  const H = top + (hi - lo) * k + 6
  const y = (v: number) => top + (hi - Math.min(hi, Math.max(lo, v))) * k
  const lw = FW / lanes.length
  const dense = sel.length > 150
  const r = sel.length > 250 ? 0.65 : 0.85
  const deepAt = isRun ? 10 : 20

  const made = sel.filter((p) => p[4] === 1).length
  const deep = sel.filter((p) => p[3] >= 20), deepMade = deep.filter((p) => p[4] === 1).length
  const tds = sel.filter((p) => p[5] === 1).length, ints = sel.filter((p) => p[7] === 1).length
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—')
  const adot = sel.length ? minus((sel.reduce((s, p) => s + p[3], 0) / sel.length).toFixed(1)) : '—'
  const ten = sel.filter((p) => p[3] >= 10).length
  const pinned = sel.filter((p) => p[3] > hi).length, floored = sel.filter((p) => p[3] < lo).length
  const windowTxt = range === 'all' ? `Season (${games} games)` : `Last ${games} games`

  // spread stacked marks across the middle of the lane only (±30%): lanes are bins, not sideline positions
  const at = (p: number[], i: number) => {
    const jx = ((((i * 37) % 17) / 16) - 0.5) * lw * 0.6, jy = ((((i * 53) % 9) / 8) - 0.5) * 0.5
    return [L + (p[2] + 0.5) * lw + jx, y(p[3]) + jy]
  }
  const order = sel.map((p, i) => [p, i] as const)
  const layer = (f: (p: number[]) => boolean) => order.filter(([p]) => f(p))

  return (
    <div>
      <div className="seg-row" style={{ gridTemplateColumns: `repeat(${both || scrOpt ? 3 : 2}, minmax(0, 1fr))` }}>
        <select aria-label="Games" value={range} onChange={(e) => setRange(e.target.value)}>
          <option value="4">Last 4</option><option value="8">Last 8</option><option value="all">Season</option>
        </select>
        <select aria-label="Part of game" value={part} onChange={(e) => setPart(e.target.value)}>
          {SHOT_PARTS.map(([v, l]) => <option key={v} value={v}>{v === 'G' ? 'Full game' : l}</option>)}
        </select>
        {(both || scrOpt) && (
          <select aria-label="Play type" value={kind} onChange={(e) => setKind(Number(e.target.value) as 0 | 1 | 2)}>
            <option value={0}>{pos === 'QB' ? 'Throws' : 'Targets'}</option>
            {nRun - nScr > 0 && <option value={1}>{scrOpt ? 'Designed runs' : 'Runs'}</option>}
            {scrOpt && <option value={2}>Scrambles</option>}
          </select>
        )}
      </div>
      <p className="take" style={{ fontSize: 15, margin: '8px 0 2px' }}>
        <span className="small">{windowTxt}: </span>
        {isRun
          ? <><b className="num">{sel.length}</b> {kind === 2 ? 'scrambles' : 'carries'} · <b className="num">{pct(made, sel.length)}</b> successful · {ten} went 10+ yds{tds ? ` · ${tds} TD` : ''}</>
          : <><b className="num">{made}</b>/{sel.length} {pos === 'QB' ? 'completed' : 'caught'} ({pct(made, sel.length)}) · aDOT {adot}{deep.length ? ` · 20+ air yds ${deepMade}/${deep.length}` : ''}{tds ? ` · ${tds} TD` : ''}{ints ? ` · ${ints} INT` : ''}</>}
      </p>
      {part === 'G' && boxTotal > sel.length && <p className="cap" style={{ margin: '0 0 6px' }}>{sel.length} of {boxTotal} {isRun ? 'carries' : passWord} have a charted direction; the rest are left out</p>}
      <div className="fieldkey" aria-hidden="true">
        <span><i className="k-dot" /> {isRun ? 'successful' : 'complete'}</span>
        <span><i className="x" /> {isRun ? 'not successful' : 'incomplete'}</span>
        {!isRun && <span><i className="sq" /> INT</span>}
        <span><i className="ring" /> TD</span>
        {hi > deepAt && <span><i className="band" /> {isRun ? '10+ yds' : 'deep (20+ air yds)'}</span>}
      </div>
      <svg className="shotcourt" viewBox={`0 0 ${W} ${H}`} role="img"
        aria-label={`${isRun ? 'Run' : 'Pass'} map for ${who}: ${sel.length} ${isRun ? 'carries' : passWord}, ${made} ${isRun ? 'successful' : 'complete'}`}>
        <rect x="0" y="0" width={W} height={H} fill="var(--card)" />
        <rect x={L} y={top} width={FW} height={(hi - lo) * k} fill="var(--inset)" />
        {isRun && lanes.map((_, i) => i % 2 === 1 && <rect key={'b' + i} x={L + i * lw} y={top} width={lw} height={(hi - lo) * k} fill="var(--text)" className="laneband" />)}
        {hi > deepAt && <rect x={L} y={y(hi)} width={FW} height={y(deepAt) - y(hi)} fill="var(--text)" className="deepband" />}
        {Array.from({ length: (hi - lo) / 5 + 1 }, (_, j) => lo + j * 5).map((yd) => (
          <line key={'l' + yd} x1={L} x2={W} y1={y(yd)} y2={y(yd)} stroke="var(--line)" strokeWidth={yd % 10 === 0 ? 0.18 : 0.1} />
        ))}
        {lanes.slice(1).map((_, i) => <line key={'v' + i} x1={L + (i + 1) * lw} x2={L + (i + 1) * lw} y1={top} y2={y(lo)} stroke="var(--line2)" strokeWidth="0.12" strokeDasharray="0.8 0.8" />)}
        <line x1={L} x2={W} y1={y(0)} y2={y(0)} stroke="var(--text2)" strokeWidth="0.3" />
        {layer((p) => p[4] === 1).map(([p, i]) => { const [cx, cy] = at(p, i); return <circle key={i} cx={cx} cy={cy} r={r} fill="var(--good)" fillOpacity={dense ? 0.7 : 0.85} stroke="var(--card)" strokeWidth="0.12" /> })}
        {layer((p) => p[4] !== 1 && p[7] !== 1).map(([p, i]) => { const [cx, cy] = at(p, i); return <path key={i} d={`M${cx - r} ${cy - r} L${cx + r} ${cy + r} M${cx - r} ${cy + r} L${cx + r} ${cy - r}`} stroke="var(--bad)" strokeWidth={dense ? 0.25 : 0.32} strokeOpacity={dense ? 0.7 : 0.85} /> })}
        {layer((p) => p[7] === 1).map(([p, i]) => { const [cx, cy] = at(p, i), s = r * 1.4; return <rect key={i} x={cx - s} y={cy - s} width={2 * s} height={2 * s} fill="var(--bad)" stroke="var(--card)" strokeWidth="0.2" /> })}
        {layer((p) => p[5] === 1).map(([p, i]) => { const [cx, cy] = at(p, i); return <circle key={'td' + i} cx={cx} cy={cy} r={r + 0.45} fill="none" stroke="var(--good)" strokeWidth="0.25" /> })}
        {Array.from({ length: (hi - lo) / 10 + 1 }, (_, j) => lo + j * 10).map((yd) => (
          <text key={'t' + yd} x={L - 0.8} y={y(yd) + 0.8} fontSize="2.3" textAnchor="end" fill={yd === 0 ? 'var(--text2)' : 'var(--faint)'}>{yd === 0 ? 'LOS' : minus(String(yd))}</text>
        ))}
        {(isRun ? RUN_SHORT : PASS_LANES).map((l, i) => <text key={l} x={L + (i + 0.5) * lw} y={H - 1.6} fontSize="2.4" textAnchor="middle" fill="var(--text2)">{l}</text>)}
      </svg>
      <ul className="lanes" style={{ gridTemplateColumns: `repeat(${lanes.length}, minmax(0, 1fr))` }}>
        {lanes.map((l, i) => {
          const ps = sel.filter((p) => p[2] === i), g = ps.filter((p) => p[4] === 1).length
          return (
            <li key={l}>
              <span className="sr">{l}: {ps.length} {isRun ? 'carries' : passWord}, {pct(g, ps.length)} {isRun ? 'successful' : 'complete'}</span>
              <b className="num" aria-hidden="true">{ps.length}</b><span aria-hidden="true">{ps.length ? pct(g, ps.length) : '—'}</span>
              <i className="share" style={{ width: `${sel.length ? (ps.length / sel.length) * 100 : 0}%` }} aria-hidden="true" />
            </li>
          )
        })}
      </ul>
      <div className="note" style={{ marginTop: 6 }}>
        Up = {isRun ? 'yards gained' : 'air yards, how far past the line it was thrown'} · boxes: plays and {isRun ? 'success' : 'completion'} rate per {isRun ? 'gap' : 'lane'}, bar = share{pinned ? ` · ${pinned} beyond ${hi} yds pinned at top` : ''}{floored ? ` · ${floored} behind −10 pinned at bottom` : ''}
      </div>
    </div>
  )
}
