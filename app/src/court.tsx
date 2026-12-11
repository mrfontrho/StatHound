import { useState } from 'react'
import { fmt, ordinal } from './lib'

export interface CourtZone { zone: string; label: string; share: number; fg: number | null; n: number; lgFg: number; lgShare?: number; rank?: number | null }

const MIN_SHOTS = 15
const HATCH = 'url(#hatch)'

/** Color for a zone. mode 'rank': rank 1..nTeams (1 = good for the subject), optional invert for the opponent's view.
 *  mode 'diff': a player's FG% vs league FG% in that zone (±8 points = full color). */
function zoneFill(z: CourtZone, mode: 'rank' | 'diff', nTeams: number, invert: boolean): string {
  if (z.n < MIN_SHOTS || z.fg == null) return HATCH
  let t: number // -1 good .. +1 bad
  if (mode === 'rank') {
    if (z.rank == null) return HATCH
    const r = invert ? nTeams + 1 - z.rank : z.rank
    t = (r - (nTeams + 1) / 2) / ((nTeams - 1) / 2)
  } else {
    t = -Math.max(-1, Math.min(1, (z.fg - z.lgFg) / 0.08))
  }
  if (Math.abs(t) < 0.25) return 'var(--mid-bg)'
  const a = 0.2 + ((Math.abs(t) - 0.25) / 0.75) * 0.6 * Math.min(1, 0.4 + z.n / 150)
  return t < 0 ? `rgba(90,169,255,${a.toFixed(2)})` : `rgba(245,158,75,${a.toFixed(2)})`
}

/** Half court (basket at top) split into five shot zones, colored per zone, with a tappable table underneath.
 *  share = how often the shooter/team goes there; fg = FG% there. */
export function Court({ zones, mode, nTeams = 30, invert = false, shareLabel, fgLabel = 'FG%' }: {
  zones: CourtZone[]; mode: 'rank' | 'diff'; nTeams?: number; invert?: boolean; shareLabel: string; fgLabel?: string
}) {
  const [sel, setSel] = useState<string | null>(null)
  const by = Object.fromEntries(zones.map((z) => [z.zone, z]))
  const f = (id: string) => (by[id] ? zoneFill(by[id], mode, nTeams, invert) : 'var(--mid-bg)')
  const stroke = (id: string) => (sel === id ? 'var(--text)' : 'var(--card)')
  const sw = (id: string) => (sel === id ? 0.6 : 0.35)
  const lab = (id: string, x: number, y: number) => {
    const z = by[id]
    if (!z) return null
    return (
      <g pointerEvents="none">
        <text x={x} y={y} textAnchor="middle" fontSize="2.6" fontWeight="700" fill="var(--text)">{Math.round(z.share * 100)}%</text>
        <text x={x} y={y + 2.6} textAnchor="middle" fontSize="1.9" fill="var(--text2)">{z.n < MIN_SHOTS ? `n${z.n}` : fmt('pct', z.fg).replace('.0%', '%')}</text>
      </g>
    )
  }
  const tap = (id: string) => () => setSel(sel === id ? null : id)
  const arc = 'M3 0 L3 14.2 A23.75 23.75 0 0 0 47 14.2 L47 0 Z'
  const swatch = (z: CourtZone) => { const c = zoneFill(z, mode, nTeams, invert); return c === HATCH ? 'var(--mid-bg)' : c }
  return (
    <div>
      <svg viewBox="-0.5 -0.5 51 36" style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label="Half-court shot zones">
        <defs>
          <pattern id="hatch" width="1.4" height="1.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="1.4" height="1.4" fill="var(--mid-bg)" /><line x1="0" y1="0" x2="0" y2="1.4" stroke="var(--line2)" strokeWidth="0.5" />
          </pattern>
        </defs>
        <rect x="0" y="0" width="50" height="35" fill={f('above3')} stroke={stroke('above3')} strokeWidth={sw('above3')} onClick={tap('above3')} />
        <path d={arc} fill={f('long')} stroke={stroke('long')} strokeWidth={sw('long')} onClick={tap('long')} />
        <circle cx="25" cy="5.25" r="14" fill={f('short')} stroke={stroke('short')} strokeWidth={sw('short')} onClick={tap('short')} />
        <circle cx="25" cy="5.25" r="4" fill={f('rim')} stroke={stroke('rim')} strokeWidth={sw('rim')} onClick={tap('rim')} />
        <rect x="0" y="0" width="3" height="14.2" fill={f('corner3')} stroke={stroke('corner3')} strokeWidth={sw('corner3')} onClick={tap('corner3')} />
        <rect x="47" y="0" width="3" height="14.2" fill={f('corner3')} stroke={stroke('corner3')} strokeWidth={sw('corner3')} onClick={tap('corner3')} />
        <rect x="-0.5" y="-0.5" width="51" height="0.5" fill="var(--card)" />
        {lab('rim', 25, 5.6)}
        {lab('short', 25, 14.5)}
        {lab('long', 25, 23.2)}
        {lab('above3', 25, 31.2)}
        {by.corner3 && <text x="1.5" y="17" textAnchor="middle" fontSize="1.9" fill="var(--text2)" pointerEvents="none">C3</text>}
        {by.corner3 && <text x="48.5" y="17" textAnchor="middle" fontSize="1.9" fill="var(--text2)" pointerEvents="none">C3</text>}
      </svg>
      <table className="zt">
        <thead><tr><th>Zone</th><th>{shareLabel}</th><th>{fgLabel}</th><th>League</th><th>{mode === 'rank' ? 'Rank' : 'Shots'}</th></tr></thead>
        <tbody>
          {zones.map((z) => (
            <tr key={z.zone} aria-selected={sel === z.zone} onClick={tap(z.zone)}>
              <td><span className="sw" style={{ background: swatch(z) }} />{z.label}</td>
              <td className="num">{Math.round(z.share * 100)}%</td>
              <td className="num">{z.n < MIN_SHOTS ? '—' : fmt('pct', z.fg)}</td>
              <td className="num" style={{ color: 'var(--muted)' }}>{fmt('pct', z.lgFg)}</td>
              <td className="num">{mode === 'rank' ? ordinal(z.rank) : z.n}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="note" style={{ marginTop: 6 }}>On the court: big number = {shareLabel.toLowerCase()}, small = {fgLabel}. Hatched = under {MIN_SHOTS} shots. Tap a zone or row to highlight it.</p>
    </div>
  )
}
