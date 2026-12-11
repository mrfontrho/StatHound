import { useState } from 'react'
import { fmt, oppTierN, ordinal, rankTierN } from './lib'
import type { GapCell, RankRow, Zone } from './types'
import { Rank } from './ui'

/** Offense rank (left) vs the defense it faces (right), from the offense's point of view:
 *  blue = good for the offense (a strong offense, or a weak defense). Bar leans to whichever side has the edge. */
export function RankPair({ row, adj, n = 32 }: { row: RankRow; adj: boolean; n?: number }) {
  const useAdj = adj && row.oAdj != null
  const o = useAdj ? row.oAdj! : row.o
  const d = useAdj ? row.dAdj! : row.d
  const diff = ((d - o) / (n - 1)) * 50
  return (
    <div className="pair">
      <div className="pv"><Rank r={o} tier={rankTierN(o, n)} /><span className="num">{row.oVal}</span></div>
      <div>
        <div className="lbl">{row.label}{useAdj && <span className="adj"> · adj.</span>}</div>
        <div className="bar" aria-hidden="true">
          <span className="mid" />
          <span className="fill" style={{ left: `${diff >= 0 ? 50 - diff : 50}%`, width: `${Math.max(Math.abs(diff), 1)}%`, background: Math.abs(diff) < 6 ? 'var(--muted)' : diff > 0 ? 'var(--good)' : 'var(--bad)' }} />
        </div>
      </div>
      <div className="pv"><Rank r={d} tier={oppTierN(d, n)} /><span className="num">{row.dVal}</span></div>
    </div>
  )
}

/** Diagonal hatch for cells whose sample is too small to trust. */
export const THIN = 'repeating-linear-gradient(135deg, var(--mid-bg) 0 6px, transparent 6px 10px)'
export const MIN_N = 20 // PROE cells (plays)
export const MIN_ZONE = 15 // zone/gap cells: already shrunk toward league average, so a lower bar

/** Rank 1–32 to a diverging fill: blue = good end, orange = bad end, grey in the middle. Thin samples fade. */
export function rankBg(r: number | null | undefined, n = 99) {
  if (r == null || n < MIN_ZONE) return THIN
  const t = (r - 16.5) / 15.5 // -1 (best) .. +1 (worst)
  if (Math.abs(t) < 0.25) return 'var(--mid-bg)'
  const a = ((Math.abs(t) - 0.25) / 0.75) * Math.min(1, 0.4 + n / 100) // fades smoothly below ~60 plays
  return t < 0 ? `rgba(90,169,255,${(0.2 + a * 0.55).toFixed(2)})` : `rgba(245,158,75,${(0.2 + a * 0.55).toFixed(2)})`
}

/** Pass zones by depth × direction. Color = rank in that zone (1st = best for whoever is being rated).
 *  verb: "allows" for a defense, "gains" for an offense. share label: whose attempts the % counts. */
export function ZoneGrid({ zones, shareOf, verb = 'allows', invert = false }: { zones: Zone[]; shareOf?: string; verb?: 'allows' | 'gains'; invert?: boolean }) {
  const [sel, setSel] = useState<number | null>(null)
  const depths = Array.from(new Set(zones.map((z) => z.depthLabel)))
  const s = sel != null ? zones[sel] : null
  return (
    <div>
      <div className="heat" style={{ gridTemplateColumns: '58px repeat(3, minmax(0,1fr))' }}>
        <span /><span className="hd">Left</span><span className="hd">Middle</span><span className="hd">Right</span>
        {depths.map((dl) => [
          <span className="rl" key={dl}>{dl === '0–9' ? '0–9 yds' : dl}</span>,
          ...zones.map((z, i) => ({ z, i })).filter(({ z }) => z.depthLabel === dl).map(({ z, i }) => (
            <button key={i} className="cell" onClick={() => setSel(sel === i ? null : i)} aria-pressed={sel === i}
              aria-label={`${dl} ${z.dir}: ${ordinal(z.rank)} of 32, ${verb} ${fmt('epa', z.epa)} EPA per attempt${shareOf ? `, ${Math.round(z.share * 100)}% of ${shareOf} attempts` : ''}`}
              style={{ background: rankBg(invert && z.rank != null ? 33 - z.rank : z.rank, z.n), border: sel === i ? '2px solid var(--text)' : '0', padding: 0 }}>
              <span className="num" style={{ fontSize: 14, fontWeight: 700, opacity: z.n < MIN_ZONE ? 0.6 : 1 }}>{z.n < MIN_ZONE ? `n${z.n}` : ordinal(z.rank)}</span>
              {shareOf && <span className="num" style={{ fontSize: 10, opacity: 0.85 }}>{Math.round(z.share * 100)}% of att.</span>}
            </button>
          )),
        ])}
      </div>
      <div className="small" style={{ textAlign: 'center', marginTop: 8, minHeight: 32 }}>
        {s ? <>{s.depthLabel === 'Behind LOS' ? 'Behind the line' : s.depthLabel + ' yds'}, {s.dir}: {verb} <b className="num">{fmt('epa', s.epa)}</b> EPA/attempt · {ordinal(s.rank)} of 32 · {s.n} attempts{shareOf ? ` · ${Math.round(s.share * 100)}% of ${shareOf} attempts` : ''}</>
          : <>↑ downfield · tap a zone for EPA and sample size · hatched = under {MIN_ZONE} attempts</>}
      </div>
    </div>
  )
}

export function GapStrip({ gaps, shareOf, verb = 'allows', invert = false }: { gaps: GapCell[]; shareOf?: string; verb?: 'allows' | 'gains'; invert?: boolean }) {
  return (
    <div className="heat" style={{ gridTemplateColumns: 'repeat(5, minmax(0,1fr))' }}>
      {gaps.map((g) => (
        <div key={g.gap} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
          <div className="cell" style={{ width: '100%', background: rankBg(invert && g.rank != null ? 33 - g.rank : g.rank, g.n ?? 99), minHeight: 64 }} aria-label={`${g.label}: ${ordinal(g.rank)} of 32, ${verb} ${fmt('epa', g.epa)} EPA per carry${shareOf ? `, ${Math.round(g.share * 100)}% of ${shareOf} carries` : ''}`}>
            <span className="num" style={{ fontSize: 14, fontWeight: 700 }}>{ordinal(g.rank)}</span>
            <span className="num" style={{ fontSize: 10, opacity: 0.85 }}>{fmt('epa', g.epa)}</span>
            {shareOf && <span className="num" style={{ fontSize: 10, opacity: 0.85 }}>{Math.round(g.share * 100)}%</span>}
            <span className="num" style={{ fontSize: 9, opacity: 0.7 }}>n{g.n ?? '—'}</span>
          </div>
          <span style={{ fontSize: 10, color: 'var(--muted)', textAlign: 'center' }}>{g.label}</span>
        </div>
      ))}
    </div>
  )
}

/** Weekly bars + 3-game average + season line. Tap a bar to read it. */
export function WeekBars({ points, throughWeek, unit, season, onPick, picked }: {
  points: { week: number; v: number | null; opp?: string }[]; throughWeek: number; unit: string
  season: number | null; onPick: (w: number) => void; picked: number | null
}) {
  const byWeek = new Map(points.map((p) => [p.week, p]))
  const weeks = Array.from({ length: throughWeek }, (_, i) => i + 1)
  const vals = points.map((p) => p.v).filter((v): v is number => v != null)
  const lo = Math.min(0, ...vals), hi = Math.max(...vals, season ?? 0) * 1.12 || 1
  const H = 160
  const y = (v: number) => H - ((v - lo) / (hi - lo)) * (H - 6)
  const zero = y(0)
  const step = 100 / weeks.length
  const roll: [number, number][] = []
  weeks.forEach((w, i) => {
    const prior = weeks.slice(0, i + 1).map((x) => byWeek.get(x)?.v).filter((v): v is number => v != null)
    if (byWeek.get(w)?.v != null && prior.length >= 3) {
      const last3 = prior.slice(-3)
      roll.push([(i + 0.5) * step, y(last3.reduce((a, b) => a + b, 0) / 3)])
    }
  })
  return (
    <div>
      <div style={{ position: 'relative', height: H, borderBottom: '1px solid var(--line2)' }}>
        {season != null && <span className="num" style={{ position: 'absolute', right: 0, top: Math.max(0, y(season) - 16), fontSize: 10, color: 'var(--text2)', background: 'var(--card)', padding: '0 3px', borderRadius: 3, zIndex: 1 }}>season {fmt(unit, season)}</span>}
        <span className="num" style={{ position: 'absolute', left: 0, top: 0, fontSize: 10, color: 'var(--faint)', zIndex: 1 }}>{fmt(unit, hi / 1.12)}</span>
        <span className="num" style={{ position: 'absolute', left: 0, bottom: 2, fontSize: 10, color: 'var(--faint)', zIndex: 1 }}>{fmt(unit, lo)}</span>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', gap: 3 }}>
          {weeks.map((w) => {
            const p = byWeek.get(w)
            const v = p?.v
            const on = picked === w
            const col = v == null ? 'transparent' : on ? 'var(--text2)' : 'var(--role)'
            return (
              <button key={w} onClick={() => v != null && onPick(w)} disabled={v == null}
                aria-label={v == null ? `Week ${w}: no game` : `Week ${w} vs ${p?.opp}: ${fmt(unit, v)}`}
                style={{ flex: 1, position: 'relative', border: 0, padding: 0, background: on ? 'color-mix(in srgb, var(--text) 8%, transparent)' : 'transparent', borderRadius: '4px 4px 0 0' }}>
                {v != null && <span style={{ position: 'absolute', left: '14%', right: '14%', top: Math.min(y(v), zero), height: Math.max(Math.abs(y(v) - zero), 2), background: col, opacity: on ? 1 : 0.7, borderRadius: 3 }} />}
              </button>
            )
          })}
        </div>
        <svg viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: H, pointerEvents: 'none' }} aria-hidden="true">
          {season != null && <line x1="0" x2="100" y1={y(season)} y2={y(season)} stroke="var(--muted)" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />}
          {lo < 0 && <line x1="0" x2="100" y1={zero} y2={zero} stroke="var(--line2)" vectorEffect="non-scaling-stroke" />}
          {roll.length > 1 && <path d={roll.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join(' ')} fill="none" stroke="var(--text)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />}
        </svg>
      </div>
      <div style={{ display: 'flex', gap: 3, marginTop: 4 }}>
        {weeks.map((w) => <span key={w} className="num" style={{ flex: 1, textAlign: 'center', fontSize: 10, color: picked === w ? 'var(--text)' : 'var(--faint)' }}>{w}</span>)}
      </div>
      <div className="row" style={{ flexWrap: 'wrap', gap: 12, marginTop: 10, fontSize: 11, color: 'var(--text2)' }}>
        <span className="row" style={{ gap: 5 }}><span style={{ width: 10, height: 10, borderRadius: 2, background: 'var(--role)' }} />One game (tap)</span>
        <span className="row" style={{ gap: 5 }}><span style={{ width: 14, height: 2, background: 'var(--text)' }} />3-game average</span>
        <span className="row" style={{ gap: 5 }}><span style={{ width: 14, borderTop: '2px dashed var(--muted)' }} />Season average</span>
      </div>
    </div>
  )
}

export function LineTrend({ points, league, unit, invert, throughWeek, xLabel = 'Wk', leagueLabel = 'League avg' }: { points: { week: number; v: number }[]; league: number; unit: string; invert: boolean; throughWeek: number; xLabel?: string; leagueLabel?: string }) {
  if (!points.length) return null
  const vals = points.map((p) => p.v).concat(league)
  const pad = (Math.max(...vals) - Math.min(...vals)) * 0.15 || 0.05
  const lo = Math.min(...vals) - pad, hi = Math.max(...vals) + pad
  const H = 130, W = 100
  const x = (w: number) => ((w - 1) / Math.max(throughWeek - 1, 1)) * (W - 4) + 2
  const y = (v: number) => (invert ? 6 + ((v - lo) / (hi - lo)) * (H - 12) : H - 6 - ((v - lo) / (hi - lo)) * (H - 12))
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.week)} ${y(p.v)}`).join(' ')
  return (
    <div>
      <div style={{ position: 'relative' }}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ width: '100%', height: H, display: 'block' }} role="img" aria-label="Weekly trend line">
          <line x1="0" x2={W} y1={y(league)} y2={y(league)} stroke="var(--muted)" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
          <path d={d} fill="none" stroke="var(--text)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
        </svg>
        <span style={{ position: 'absolute', right: 0, top: Math.max(0, y(league) - 16), fontSize: 10, color: 'var(--muted)', background: 'var(--card)', padding: '0 4px' }}>{leagueLabel} {fmt(unit, league)}</span>
        <span className="num" style={{ position: 'absolute', left: 0, top: 0, fontSize: 10, color: 'var(--faint)' }}>{fmt(unit, invert ? lo : hi)}</span>
        <span className="num" style={{ position: 'absolute', left: 0, bottom: 0, fontSize: 10, color: 'var(--faint)' }}>{fmt(unit, invert ? hi : lo)}</span>
      </div>
      <div className="num" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--faint)', marginTop: 4 }}>
        <span>{xLabel} 1</span><span>{xLabel} {throughWeek}</span>
      </div>
    </div>
  )
}

export function PctBar({ pct, tier }: { pct: number | null; tier: string }) {
  const color = tier === 'good' ? 'var(--good)' : tier === 'bad' ? 'var(--bad)' : tier === 'role' ? 'var(--role)' : tier === 'style' ? 'var(--run)' : 'var(--muted)'
  return (
    <span className="pctbar">
      <span className="med" />
      <span className="fill" style={{ width: `${pct ?? 0}%`, background: color }} />
    </span>
  )
}

export function ProeGrid({ cells }: { cells: { down: number; dist: string; v: number | null; n: number }[] }) {
  const dists = ['1–2', '3–6', '7–10', '11+']
  return (
    <div>
      <div className="heat" style={{ gridTemplateColumns: '44px repeat(4, minmax(0,1fr))' }}>
        <span className="hd" style={{ fontSize: 10, textAlign: 'left' }}>Down · to go</span>
        {dists.map((d) => <span key={d} className="hd">{d}</span>)}
        {[1, 2, 3].map((dn) => [
          <span key={`l${dn}`} className="rl" style={{ fontSize: 12 }}>{ordinal(dn)}</span>,
          ...dists.map((ds) => {
            const c = cells.find((x) => x.down === dn && x.dist === ds)
            const v = c?.v ?? null, n = c?.n ?? 0
            const a = v == null ? 0 : Math.min(Math.abs(v) / 0.15, 1) * Math.min(1, 0.4 + n / 100)
            const bg = v == null || n < MIN_N ? THIN : v >= 0 ? `rgba(155,123,255,${(0.12 + a * 0.6).toFixed(2)})` : `rgba(43,179,163,${(0.12 + a * 0.6).toFixed(2)})`
            return (
              <div key={`${dn}${ds}`} className="cell" style={{ background: bg, opacity: n < MIN_N ? 0.7 : 1 }} aria-label={`${ordinal(dn)} and ${ds}: ${fmt('pct', v, true)} pass rate over expected, ${n} plays`}>
                <span className="num" style={{ fontSize: 13, fontWeight: 600 }}>{n ? fmt('pct', v, true).replace('.0%', '%') : '—'}</span>
                <span className="num" style={{ fontSize: 10, opacity: 0.8 }}>n{n}</span>
              </div>
            )
          }),
        ])}
      </div>
      <div className="small" style={{ textAlign: 'center', marginTop: 6 }}>Hatched = under {MIN_N} plays: too few to read.</div>
      <div className="legend"><span>Runs more</span><span className="ramp" style={{ background: 'linear-gradient(90deg, var(--run), var(--mid-bg), var(--pass))' }} /><span>Passes more</span></div>
    </div>
  )
}
