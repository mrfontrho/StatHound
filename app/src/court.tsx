import { useState } from 'react'
import { fmt, ordinal } from './lib'

export interface CourtZone {
  zone: string; label: string; share: number; n: number
  fg: number | null; lgFg: number; lgShare?: number
  pps?: number | null; lgPps?: number; rank?: number | null; shareRank?: number | null
}

const MIN_SHOTS = 15
const FULL = 0.12 // ±0.12 points per shot vs league = full color
const MID = 0.03 // within ±0.03 = grey

/** -1 (bad for the subject) .. +1 (good). goodWhen: is a higher points-per-shot good news for the subject? */
function score(z: CourtZone, goodWhen: 'high' | 'low'): number | null {
  if (z.n < MIN_SHOTS || z.pps == null || z.lgPps == null) return null
  const d = (z.pps - z.lgPps) * (goodWhen === 'high' ? 1 : -1)
  return Math.max(-1, Math.min(1, d / FULL))
}

function color(t: number | null): string {
  if (t == null) return 'transparent'
  if (Math.abs(t) < MID / FULL) return 'var(--role)'
  const a = 0.45 + 0.55 * Math.abs(t)
  return `color-mix(in srgb, var(${t > 0 ? '--good' : '--bad'}) ${Math.round(a * 100)}%, transparent)`
}

/** Shot zones as bars: bar length = share of shots (tick = league share); bar color = points per shot vs league.
 *  Replaces a court drawing, where big zones dominated the eye regardless of how much they mattered. */
export function ZoneBars({ zones, goodWhen, shareLabel, ppsLabel, who, showRank = false, nTeams = 30, rankLabel = 'Rank' }: {
  zones: CourtZone[]; goodWhen: 'high' | 'low'; shareLabel: string; ppsLabel: string; who: string
  showRank?: boolean; nTeams?: number; rankLabel?: string
}) {
  const [sel, setSel] = useState<string | null>(null)
  const max = Math.max(0.45, ...zones.map((z) => Math.max(z.share, z.lgShare ?? 0)))
  return (
    <div>
      <div className="zb" role="table" aria-label="Shot zones">
        <div className="zb-row zb-head" role="row">
          <span role="columnheader">Zone</span>
          <span role="columnheader">{shareLabel}</span>
          <span role="columnheader" className="num" style={{ textAlign: 'right' }}>Share</span>
          <span role="columnheader" className="num" style={{ textAlign: 'right' }}>{ppsLabel}</span>
        </div>
        {zones.map((z) => {
          const t = score(z, goodWhen)
          const open = sel === z.zone
          return (
            <div key={z.zone} role="row" className="zb-row" aria-selected={open} onClick={() => setSel(open ? null : z.zone)}>
              <span className="zb-lab">{z.label}</span>
              <span className="zb-track" aria-label={`${Math.round(z.share * 100)}% of shots`}>
                <span className={'zb-bar' + (t == null ? ' few' : '')} style={{ width: `${(z.share / max) * 100}%`, background: color(t) }} />
                {z.lgShare != null && <span className="zb-tick" style={{ left: `${(z.lgShare / max) * 100}%` }} />}
              </span>
              <span className="num" style={{ textAlign: 'right', color: 'var(--text2)' }}>{Math.round(z.share * 100)}%</span>
              <span className="num zb-val">
                {z.n < MIN_SHOTS || z.pps == null ? <span className="small">n {z.n}</span> : z.pps.toFixed(2)}
                {showRank && z.rank != null && z.n >= MIN_SHOTS && <span className="small"> · {ordinal(z.rank)}</span>}
              </span>
              {open && (
                <span className="zb-more small">
                  {z.n} shots · FG {fmt('pct', z.fg)} (league {fmt('pct', z.lgFg)}) · {z.pps != null ? z.pps.toFixed(2) : '—'} pts/shot (league {z.lgPps?.toFixed(2)})
                  {z.lgShare != null && ` · league share ${Math.round(z.lgShare * 100)}%`}
                  {showRank && z.rank != null && ` · ${rankLabel} ${ordinal(z.rank)} of ${nTeams}`}
                </span>
              )}
            </div>
          )
        })}
      </div>
      <div className="note" style={{ marginTop: 6 }}>Tick = league share · blue = better for {who} · dashed = under {MIN_SHOTS} shots · tap a row</div>
    </div>
  )
}

/** Half court in ESPN feet: x 0–50 across, y = feet from the baseline (rim at 5.25). */
function CourtLines() {
  const s = { fill: 'none', stroke: 'var(--line2)', strokeWidth: 0.3 }
  return (
    <g {...s}>
      <rect x="0" y="0" width="50" height="47" />
      <rect x="17" y="0" width="16" height="19" />
      <circle cx="25" cy="19" r="6" />
      <line x1="22" x2="28" y1="4" y2="4" />
      <circle cx="25" cy="5.25" r="0.75" />
      <path d="M21 5.25 A4 4 0 0 0 29 5.25" />
      <path d="M3 0 L3 14.2 A23.75 23.75 0 0 0 47 14.2 L47 0" />
      <path d="M19 47 A6 6 0 0 1 31 47" />
    </g>
  )
}

type ShotRange = '10' | '20' | 'all'
export const SHOT_PARTS: [string, string, (p: number) => boolean][] = [
  ['G', 'Game', () => true], ['1H', '1st half', (p) => p <= 2], ['2H', '2nd half', (p) => p >= 3],
  ['Q1', 'Q1', (p) => p === 1], ['Q2', 'Q2', (p) => p === 2], ['Q3', 'Q3', (p) => p === 3], ['Q4', 'Q4', (p) => p === 4],
]

/** Every field-goal attempt on a half court: blue dot = made, orange × = missed (shape differs, not only color).
 *  shots: [gameIndex, x, y (feet out from the rim), made, is3, period]; nGames = games in the season list. */
export function ShotChart({ shots, nGames, who }: { shots: number[][]; nGames: number; who: string }) {
  const [range, setRange] = useState<ShotRange>('10')
  const [part, setPart] = useState('G')
  const [kind, setKind] = useState<'all' | '2' | '3'>('all')
  const first = range === 'all' ? 0 : Math.max(0, nGames - Number(range))
  const keep = (SHOT_PARTS.find((x) => x[0] === part) ?? SHOT_PARTS[0])[2]
  const sel = shots.filter((s) => s[0] >= first && keep(s[5]) && (kind === 'all' || (kind === '3' ? s[4] === 1 : s[4] === 0)))
  const made = sel.filter((s) => s[3] === 1).length
  const t3 = sel.filter((s) => s[4] === 1), m3 = t3.filter((s) => s[3] === 1).length
  const pct = (m: number, a: number) => (a ? `${Math.round((m / a) * 100)}%` : '—')
  const r = sel.length > 400 ? 0.45 : 0.6
  return (
    <div>
      <div className="seg-row">
        <select aria-label="Games" value={range} onChange={(e) => setRange(e.target.value as ShotRange)}>
          <option value="10">Last 10</option><option value="20">Last 20</option><option value="all">Season</option>
        </select>
        <select aria-label="Part of game" value={part} onChange={(e) => setPart(e.target.value)}>
          {SHOT_PARTS.map(([k, l]) => <option key={k} value={k}>{k === 'G' ? 'Full game' : l}</option>)}
        </select>
        <select aria-label="Shot type" value={kind} onChange={(e) => setKind(e.target.value as 'all' | '2' | '3')}>
          <option value="all">All shots</option><option value="2">2s only</option><option value="3">3s only</option>
        </select>
      </div>
      <p className="take" style={{ fontSize: 15, margin: '8px 0 6px' }}>
        <b className="num">{made}</b>/{sel.length} FG ({pct(made, sel.length)}){kind !== '2' && <> · <b className="num">{m3}</b>/{t3.length} 3P ({pct(m3, t3.length)})</>}
      </p>
      <svg className="shotcourt" viewBox="-1 -1 52 44" role="img" aria-label={`Shot chart for ${who}: ${made} of ${sel.length} made`}>
        <rect x="-1" y="-1" width="52" height="44" fill="var(--inset)" />
        <CourtLines />
        {sel.map((s, i) => {
          // integer-foot coordinates stack up: spread repeats a little, deterministically
          const jx = (((i * 37) % 9) - 4) * 0.09, jy = (((i * 53) % 9) - 4) * 0.09
          const x = Math.min(49.6, Math.max(0.4, s[1] + jx)), y = Math.min(42.5, s[2] + 5.25 + jy)
          return s[3] === 1
            ? <circle key={i} cx={x} cy={y} r={r} fill="var(--good)" fillOpacity="0.85" stroke="var(--card)" strokeWidth="0.12" />
            : <path key={i} d={`M${x - r} ${y - r} L${x + r} ${y + r} M${x - r} ${y + r} L${x + r} ${y - r}`} stroke="var(--bad)" strokeWidth="0.32" strokeOpacity="0.8" />
        })}
      </svg>
      <div className="note" style={{ marginTop: 6 }}><span style={{ color: 'var(--good)' }}>●</span> made · <span style={{ color: 'var(--bad)' }}>×</span> missed · rim at top · long heaves pinned to the bottom edge</div>
    </div>
  )
}
