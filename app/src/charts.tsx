import { useState } from 'react'
import { fmt, ordinal } from './lib'
import type { GapCell, RankRow, Zone } from './types'

/** One offense-vs-defense row. Label + both raw values on the left, a diverging bar that leans toward the
 *  side with the edge, and "5 v 31" on the right with only the advantaged side colored. Offense POV. */
export function RankPair({ row, adj, n = 32 }: { row: RankRow; adj: boolean; n?: number }) {
  const useAdj = adj && row.oAdj != null
  const o = useAdj ? row.oAdj! : row.o
  const d = useAdj ? row.dAdj! : row.d
  const diff = ((d - o) / (n - 1)) * 50
  const even = Math.abs(d - o) <= 5 // within 5 ranks: not a real edge
  const col = even ? 'var(--muted)' : diff > 0 ? 'var(--good)' : 'var(--bad)'
  return (
    <div className="pair">
      <div className="lbl">{row.label}<span className="num">{row.oVal} v {row.dVal}</span></div>
      <div className="bar" aria-hidden="true">
        <span className="mid" />
        <span className="fill" style={{ left: `${diff >= 0 ? 50 - diff : 50}%`, width: `${Math.max(Math.abs(diff), 1)}%`, background: col }} />
      </div>
      <div className="rr num" aria-label={`offense ${ordinal(o)}, defense ${ordinal(d)} of ${n}`}>
        <span style={{ color: !even && diff > 0 && o <= n / 3 ? 'var(--good)' : !even && diff < 0 && o > n - n / 3 ? 'var(--bad)' : undefined }}>{o}</span>
        <span className="vs">v</span>
        <span style={{ color: !even && diff > 0 && d > n - n / 3 ? 'var(--good)' : !even && diff < 0 && d <= n / 3 ? 'var(--bad)' : undefined }}>{d}</span>
      </div>
    </div>
  )
}

/** Compact edge bar for game lists: offense rank vs the defense it faces, offense POV. */
export function EdgeRow({ off, o, d, n = 32 }: { off: string; o: number; d: number; n?: number }) {
  const diff = ((d - o) / (n - 1)) * 50
  const even = Math.abs(d - o) <= 5 // within 5 ranks: not a real edge
  return (
    <div className="edgerow" aria-label={`${off} offense ${ordinal(o)} vs defense ${ordinal(d)}`}>
      <b>{off}</b>
      <span className="edgebar"><span className="mid" /><span className="fill" style={{ left: `${diff >= 0 ? 50 - diff : 50}%`, width: `${Math.max(Math.abs(diff), 1.5)}%`, background: even ? 'var(--muted)' : diff > 0 ? 'var(--good)' : 'var(--bad)' }} /></span>
      <span className="num" style={{ textAlign: 'right', color: 'var(--text2)' }}>{o} <span style={{ color: 'var(--muted)' }}>v</span> {d}</span>
    </div>
  )
}

/** Season results as a strip of squares: margin inside, tap for the score. */
export function ResultStrip({ games, label }: { games: { key: string; res: string | null; tag: string; opp: string; home: boolean; href?: string }[]; label: (g: { opp: string; home: boolean; res: string | null; tag: string }) => string }) {
  const [sel, setSel] = useState<string | null>(null)
  const parse = (r: string) => { const m = r.match(/^([WLT])\D*(\d+)[–-](\d+)/); return m ? { k: m[1], mg: Number(m[2]) - Number(m[3]) } : { k: 'T', mg: 0 } }
  const g = games.find((x) => x.key === sel)
  const wins = games.filter((x) => x.res?.startsWith('W')).length
  return (
    <div>
      <div className="rstrip">
        {games.map((x) => {
          const p = parse(x.res ?? '')
          return (
            <button key={x.key} className={p.k.toLowerCase()} aria-pressed={sel === x.key} onClick={() => setSel(sel === x.key ? null : x.key)} aria-label={label(x)}>
              <span className="op">{x.home ? '' : '@'}{x.opp}</span>{p.mg > 0 ? '+' + p.mg : p.mg < 0 ? '−' + Math.abs(p.mg) : '0'}<span>{x.tag}</span>
            </button>
          )
        })}
      </div>
      <div className="small" style={{ marginTop: 8, minHeight: 18 }}>
        {g ? <>{label(g)}{g.href && <> · <a className="link" href={g.href}>{g.opp} ›</a></>}</> : <>{wins}–{games.length - wins} · opponent, point margin, then {games[0] && /^\d+$/.test(games[0].tag) ? 'week' : 'date'} · tap a game</>}
      </div>
    </div>
  )
}

/** Point estimate with a ±band around zero. Used for offense-vs-defense ratings. */
export function IntervalBar({ v, band, max = 15 }: { v: number; band: number; max?: number }) {
  const m = Math.max(max, Math.abs(v) + band + 1)
  const x = (t: number) => `${((t + m) / (2 * m)) * 100}%`
  const tone = Math.abs(v) <= band ? 'var(--muted)' : v > 0 ? 'var(--good)' : 'var(--bad)'
  return (
    <div className="ival" aria-label={`${v.toFixed(1)} plus or minus ${band.toFixed(1)}`}>
      <span className="axis" />
      <span className="zero" style={{ left: x(0) }} />
      <span className="band" style={{ left: x(v - band), width: `${(band / m) * 100}%`, background: tone }} />
      <span className="pt" style={{ left: x(v), background: tone }} />
      <span className="lab" style={{ left: x(-m + 0.5), transform: 'none' }}>−{Math.round(m)}</span>
      <span className="lab" style={{ left: x(0) }}>0</span>
      <span className="lab" style={{ left: 'auto', right: 0, transform: 'none' }}>+{Math.round(m)}</span>
    </div>
  )
}

/** A style stat as a position on a track (teal ← → violet ends), not a grade. pos 0..1. */
export function StyleSlider({ title, sub, pos, lo, hi, plain = false }: { title: string; sub: string; pos: number; lo: string; hi: string; plain?: boolean }) {
  return (
    <div className="slider">
      <div><div className="t">{title}</div><div className="s">{sub}</div></div>
      <div>
        <div className={'trk' + (plain ? ' plain' : '')}><span className="dot2" style={{ left: `${Math.max(0, Math.min(1, pos)) * 100}%` }} /></div>
        <div className="ends"><span>{lo}</span><span>{hi}</span></div>
      </div>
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
  return `color-mix(in srgb, var(${t < 0 ? '--good' : '--bad'}) ${Math.round((0.2 + a * 0.55) * 100)}%, transparent)`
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
              aria-label={`${dl} ${z.dir === 'all' ? 'all directions' : z.dir}: ${ordinal(z.rank)} of 32, ${verb} ${fmt('epa', z.epa)} EPA per attempt${shareOf ? `, ${Math.round(z.share * 100)}% of ${shareOf} attempts` : ''}`}
              style={{ background: rankBg(invert && z.rank != null ? 33 - z.rank : z.rank, z.n), border: sel === i ? '2px solid var(--text)' : '0', padding: 0, position: 'relative', gridColumn: z.dir === 'all' ? 'span 3' : undefined }}>
              <span className="num" style={{ fontSize: 16, fontWeight: 700, opacity: z.n < MIN_ZONE ? 0.6 : 1 }}>{z.n < MIN_ZONE || z.rank == null ? '—' : Math.round(z.rank)}</span>
              {shareOf && <span aria-hidden="true" style={{ position: 'absolute', left: 6, bottom: 5, height: 3, borderRadius: 2, background: 'var(--text)', opacity: 0.7, width: `calc(${Math.min(1, z.share / 0.25) * 100}% - 12px)` }} />}
            </button>
          )),
        ])}
      </div>
      <div className="small" style={{ textAlign: 'center', marginTop: 8, minHeight: 32 }}>
        {s ? <>{s.depthLabel === 'Behind LOS' ? 'Behind the line' : s.depthLabel + ' yds'}, {s.dir === 'all' ? 'any direction' : s.dir}: {verb} <b className="num">{fmt('epa', s.epa)}</b> EPA/attempt · {ordinal(s.rank)} of 32 · {s.n} attempts{shareOf ? ` · ${Math.round(s.share * 100)}% of ${shareOf} attempts` : ''}</>
          : <>↑ downfield · number = rank{shareOf ? ` · bar = ${shareOf} share` : ''} · tap for detail</>}
      </div>
    </div>
  )
}

export function GapStrip({ gaps, shareOf, verb = 'allows', invert = false }: { gaps: GapCell[]; shareOf?: string; verb?: 'allows' | 'gains'; invert?: boolean }) {
  const [sel, setSel] = useState<string | null>(null)
  const g = gaps.find((x) => x.gap === sel)
  return (
    <div>
      <div className="heat" style={{ gridTemplateColumns: 'repeat(5, minmax(0,1fr))' }}>
        {gaps.map((x) => (
          <div key={x.gap} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <button className="cell" onClick={() => setSel(sel === x.gap ? null : x.gap)} aria-pressed={sel === x.gap}
              style={{ width: '100%', background: rankBg(invert && x.rank != null ? 33 - x.rank : x.rank, x.n ?? 99), minHeight: 50, border: sel === x.gap ? '2px solid var(--text)' : 0, padding: 0, position: 'relative' }}
              aria-label={`${x.label}: ${ordinal(x.rank)} of 32, ${verb} ${fmt('epa', x.epa)} EPA per carry${shareOf ? `, ${Math.round(x.share * 100)}% of ${shareOf} carries` : ''}`}>
              <span className="num" style={{ fontSize: 16, fontWeight: 700 }}>{x.rank == null ? '—' : Math.round(x.rank)}</span>
              {shareOf && <span aria-hidden="true" style={{ position: 'absolute', left: 5, bottom: 5, height: 3, borderRadius: 2, background: 'var(--text)', opacity: 0.7, width: `calc(${Math.min(1, x.share / 0.35) * 100}% - 10px)` }} />}
            </button>
            <span style={{ fontSize: 11, color: 'var(--muted)', textAlign: 'center' }}>{x.label}</span>
          </div>
        ))}
      </div>
      <div className="small" style={{ textAlign: 'center', marginTop: 6, minHeight: 18 }}>
        {g ? <>{g.label}: {verb} <b className="num">{fmt('epa', g.epa)}</b> EPA/carry · {ordinal(g.rank)} of 32 · {g.n ?? '—'} carries{shareOf ? ` · ${Math.round(g.share * 100)}% of ${shareOf} carries` : ''}</> : <>Run gaps, left to right · tap for detail</>}
      </div>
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
        {lo < 0 && <span className="num" style={{ position: 'absolute', left: 0, bottom: 2, fontSize: 10, color: 'var(--faint)', zIndex: 1 }}>{fmt(unit, lo)}</span>}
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
      <div className="note" style={{ marginTop: 6 }}>Bars = games · line = 3-game avg · dashed = season</div>
    </div>
  )
}

export function LineTrend({ points, league, unit, invert, throughWeek, xLabel = 'Wk', leagueLabel = 'League avg', fill = false, neutral = false }: { points: { week: number; v: number }[]; league: number; unit: string; invert: boolean; throughWeek: number; xLabel?: string; leagueLabel?: string; fill?: boolean; neutral?: boolean }) {
  if (!points.length) return null
  const vals = points.map((p) => p.v).concat(league)
  const pad = (Math.max(...vals) - Math.min(...vals)) * 0.15 || 0.05
  const lo = Math.min(...vals) - pad, hi = Math.max(...vals) + pad
  const H = 130, W = 100
  const x = (w: number) => ((w - 1) / Math.max(throughWeek - 1, 1)) * (W - 14) + 2
  const y = (v: number) => (invert ? 6 + ((v - lo) / (hi - lo)) * (H - 12) : H - 6 - ((v - lo) / (hi - lo)) * (H - 12))
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.week)} ${y(p.v)}`).join(' ')
  const area = `${d} L${x(points[points.length - 1].week)} ${y(league)} L${x(points[0].week)} ${y(league)} Z`
  const last = points[points.length - 1]
  const good = (v: number) => (invert ? v < league : v > league)
  return (
    <div>
      <div style={{ position: 'relative' }}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ width: '100%', height: H, display: 'block' }} role="img" aria-label="Trend line">
          {fill && (
            <>
              <defs>
                <clipPath id="lt-above"><rect x="0" y="0" width={W} height={y(league)} /></clipPath>
                <clipPath id="lt-below"><rect x="0" y={y(league)} width={W} height={H - y(league)} /></clipPath>
              </defs>
              <path d={area} fill="var(--good)" opacity="0.18" clipPath="url(#lt-above)" />
              <path d={area} fill="var(--bad)" opacity="0.18" clipPath="url(#lt-below)" />
            </>
          )}
          <line x1="0" x2={W} y1={y(league)} y2={y(league)} stroke="var(--faint)" vectorEffect="non-scaling-stroke" />
          <path d={d} fill="none" stroke="var(--text)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
        </svg>
        <span style={{ position: 'absolute', left: 0, top: Math.max(0, y(league) - 15), fontSize: 11, color: 'var(--muted)' }}>{leagueLabel} {fmt(unit, league)}</span>
        <span className="num" style={{ position: 'absolute', right: 0, top: Math.max(0, Math.min(H - 16, y(last.v) - 8)), fontSize: 12, fontWeight: 700, color: neutral ? 'var(--text)' : good(last.v) ? 'var(--good)' : 'var(--bad)' }}>{fmt(unit, last.v)}</span>
      </div>
      <div className="num" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--faint)', marginTop: 4 }}>
        <span>{xLabel} 1</span><span style={{ marginRight: 40 }}>{xLabel} {throughWeek}</span>
      </div>
    </div>
  )
}

export function PctBar({ pct, tier }: { pct: number | null; tier: string }) {
  // good/bad = solid polarity color with white label; middle = translucent grey; role/style = hatched (a role, not a grade)
  const strong = tier === 'good' || tier === 'bad'
  const base = tier === 'good' ? 'var(--good)' : tier === 'bad' ? 'var(--bad)' : tier === 'style' ? 'var(--run)' : tier === 'role' ? 'var(--role)' : 'var(--muted)'
  const bg = strong ? base
    : tier === 'role' || tier === 'style' ? `repeating-linear-gradient(135deg, color-mix(in srgb, ${base} 70%, transparent) 0 5px, color-mix(in srgb, ${base} 40%, transparent) 5px 9px)`
    : `color-mix(in srgb, ${base} 55%, transparent)`
  const p = pct ?? 0
  return (
    <span className="pctbar">
      <span className="med" />
      <span className="fill" style={{ width: `${p}%`, background: bg, opacity: strong ? 0.85 : 1 }} />
      {pct != null && <span className="pn" style={p > 18 ? { right: `calc(${100 - p}% + 5px)`, color: strong ? '#fff' : 'var(--text)' } : { left: `calc(${p}% + 5px)` }}>{Math.round(p)}</span>}
      {pct == null && <span className="pn" style={{ left: 6, color: 'var(--muted)', fontWeight: 500 }}>not ranked</span>}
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
            const bg = v == null || n < MIN_N ? THIN : `color-mix(in srgb, var(${v >= 0 ? '--pass' : '--run'}) ${Math.round((0.12 + a * 0.6) * 100)}%, transparent)`
            return (
              <div key={`${dn}${ds}`} className="cell" style={{ background: bg, opacity: n < MIN_N ? 0.7 : 1 }} aria-label={`${ordinal(dn)} and ${ds}: ${fmt('pct', v, true)} pass rate over expected, ${n} plays`}>
                <span className="num" style={{ fontSize: 14, fontWeight: 600 }}>{n && v != null ? (() => { const w = Math.round(v * 100); return (w > 0 ? '+' : w < 0 ? '−' : '') + Math.abs(w) + '%' })() : '—'}</span>
                <span style={{ display: 'block', fontSize: 9, color: 'var(--muted)' }}>{n} plays</span>
              </div>
            )
          }),
        ])}
      </div>
      <div className="legend"><span>Runs more</span><span className="ramp" style={{ background: 'linear-gradient(90deg, var(--run), var(--mid-bg), var(--pass))' }} /><span>Passes more</span></div>
    </div>
  )
}

/** "Last n vs the n before" as tiles: each has the value, a direction pill colored by polarity
 *  (strong fill only when the shift is bigger than normal noise) and a mini chart of the 2n games
 *  with each window's average drawn across it. Role/style stats stay neutral grey. */
export function ChangeTiles({ change, games, n }: {
  change: { metric: string; label: string; polarity: string; now: string; prior: string; delta: string; diff: number; notable: boolean; se?: number | null }[]
  games: Record<string, number | string | null>[]; n: number
}) {
  const recent = games.slice(-2 * n)
  const arrowOf = (d: number) => (Math.abs(d) < 1e-9 ? '→' : d > 0 ? '▲' : '▼')
  const moveTxt = (c: (typeof change)[number]) => `${c.label} ${arrowOf(c.diff)} ${c.delta.split(' ±')[0].replace(/^[+−-]/, '')}`
  const notable = change.filter((c) => c.notable)
  const biggest = [...change].sort((a, b) => Math.abs(b.diff) / (b.se || 1e9) - Math.abs(a.diff) / (a.se || 1e9))[0]
  return (
    <div className="chg">
      <p className="cap" style={{ gridColumn: '1 / -1', margin: 0 }}>
        {notable.length > 0 ? <>Beyond normal noise: <b>{notable.map(moveTxt).join(' · ')}</b></>
          : biggest ? <>Nothing beyond normal noise · biggest move: <b>{moveTxt(biggest)}</b></> : null}
      </p>
      {change.map((c) => {
        const graded = c.polarity === 'higher' || c.polarity === 'lower'
        const better = (c.polarity === 'lower' ? -c.diff : c.diff) > 0
        const flat = Math.abs(c.diff) < 1e-9
        const tone = !graded || flat ? 'mid' : better ? 'good' : 'bad'
        const vals = recent.map((g) => (typeof g[c.metric] === 'number' ? (g[c.metric] as number) : null))
        const nums = vals.filter((v): v is number => v != null)
        const showSpark = nums.length >= n + 2
        const hi = Math.max(...nums, 0), lo = Math.min(...nums, 0)
        const H = 36, W = 100
        const y = (v: number) => H - 2 - ((v - lo) / (hi - lo || 1)) * (H - 4)
        const mean = (xs: (number | null)[]) => { const a = xs.filter((v): v is number => v != null); return a.length ? a.reduce((s, v) => s + v, 0) / a.length : null }
        const split = vals.length - Math.min(n, vals.length)
        const mPrior = mean(vals.slice(0, split)), mLast = mean(vals.slice(split))
        const bw = W / Math.max(vals.length, 1)
        const col = tone === 'good' ? 'var(--good)' : tone === 'bad' ? 'var(--bad)' : 'var(--text2)'
        const arrow = arrowOf(c.diff)
        return (
          <div key={c.metric} className={`kpi chgtile ${c.notable ? 'notable' : ''}`}>
            <div className="k">{c.label}</div>
            <div className="row" style={{ alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
              <span className="v" style={{ fontSize: 20 }}>{c.now}</span>
              <span className={`rk sm ${tone}${c.notable && tone !== 'mid' ? ' strong' : ''}`} style={{ minWidth: 0 }}>{arrow} {c.delta.split(' ±')[0].replace(/^[+−-]/, '')}</span>
            </div>
            {showSpark && (
              <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="spark" role="img"
                aria-label={`${c.label}, last ${2 * n} games: before ${c.prior}, last ${n} ${c.now}`}>
                {vals.map((v, i) => v == null ? null : (
                  <rect key={i} x={i * bw + bw * 0.18} width={bw * 0.64} y={Math.min(y(v), y(0))} height={Math.max(Math.abs(y(v) - y(0)), 1.2)} rx="1"
                    fill={i < split ? 'var(--role)' : col} opacity={i < split ? 0.45 : 0.8} />
                ))}
                {mPrior != null && <line x1="0" x2={split * bw} y1={y(mPrior)} y2={y(mPrior)} stroke="var(--muted)" strokeWidth="1.5" strokeDasharray="3 2" vectorEffect="non-scaling-stroke" />}
                {mLast != null && <line x1={split * bw} x2={W} y1={y(mLast)} y2={y(mLast)} stroke="var(--text)" strokeWidth="2" vectorEffect="non-scaling-stroke" />}
              </svg>
            )}
            <div className="m">was {c.prior} · {c.notable ? <b style={{ color: 'var(--text)' }}>beyond noise</b> : 'within noise'}</div>
          </div>
        )
      })}
      <p className="note" style={{ gridColumn: '1 / -1', margin: '2px 0 0' }}>
        Bars = each game ({n} before, then last {n}) · lines = each stretch's average · {graded(change) ? 'blue = better, orange = worse · ' : ''}grey = role stat, not good or bad · filled pill = bigger than normal noise
      </p>
    </div>
  )
  function graded(cs: { polarity: string }[]) { return cs.some((x) => x.polarity === 'higher' || x.polarity === 'lower') }
}
