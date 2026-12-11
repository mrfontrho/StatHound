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
  return t > 0 ? `rgba(90,169,255,${a.toFixed(2)})` : `rgba(245,158,75,${a.toFixed(2)})`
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
          <span role="columnheader" className="num">{ppsLabel}</span>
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
                <span className="zb-pct">{Math.round(z.share * 100)}%</span>
              </span>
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
      <div className="zb-legend small">
        <span><i style={{ background: color(1) }} />better for {who}</span>
        <span><i style={{ background: color(0) }} />within ±{MID.toFixed(2)}</span>
        <span><i style={{ background: color(-1) }} />worse for {who}</span>
        <span><i className="tick" />league share</span>
      </div>
      <p className="note" style={{ marginTop: 4 }}>Bar length = {shareLabel.toLowerCase()}. Color = points per shot vs league in that zone. Outlined bar = under {MIN_SHOTS} shots. Tap a row for FG% and counts.</p>
    </div>
  )
}
