import { useState } from 'react'
import { GapStrip, LineTrend, ProeGrid, ResultStrip, StyleSlider, ZoneGrid } from '../charts'
import { fmt, href, oppTier, ordinal, useData, useFollow } from '../lib'
import type { TeamsTable, TeamView } from '../types'
import { ErrorBox, Header, Icon, InfoButton, Loading, Rank, Segmented } from '../ui'

type SortKey = 'offAdj' | 'defAdj' | 'offSucc' | 'defSucc' | 'proe' | 'net'

/** Offense vs defense scatter: x = offense EPA/play over average, y = defense EPA allowed under average (up = better). */
function Quadrant({ rows, follow }: { rows: TeamsTable['rows']; follow: string[] }) {
  const W = 340, H = 300, P = 26
  const xs = rows.map((r) => r.offAdj), ys = rows.map((r) => -r.defAdj)
  const pad = (a: number[]) => { const lo = Math.min(...a, 0), hi = Math.max(...a, 0), p = (hi - lo) * 0.1; return [lo - p, hi + p] }
  const [x0, x1] = pad(xs), [y0, y1] = pad(ys)
  const x = (v: number) => P + ((v - x0) / (x1 - x0)) * (W - 2 * P)
  const y = (v: number) => H - P - ((v - y0) / (y1 - y0)) * (H - 2 * P)
  const rk = (a: number[], v: number) => a.filter((t) => t > v).length
  const show = (r: TeamsTable['rows'][number]) => { const a = rk(xs, r.offAdj), b = rk(ys, -r.defAdj); return a < 5 || a >= xs.length - 5 || b < 5 || b >= ys.length - 5 || follow.includes(r.team) }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label="Scatter of offense versus defense efficiency for all 32 teams">
      <line x1={x(0)} x2={x(0)} y1={P - 10} y2={H - P} stroke="var(--line2)" />
      <line x1={P} x2={W - P + 10} y1={y(0)} y2={y(0)} stroke="var(--line2)" />
      <text x={W - P} y={P - 12} textAnchor="end" fontSize="10" fill="var(--good)">good O, good D</text>
      <text x={P} y={P - 12} fontSize="10" fill="var(--muted)">good D only</text>
      <text x={W - P} y={H - 6} textAnchor="end" fontSize="10" fill="var(--muted)">good O only</text>
      <text x={P} y={H - 6} fontSize="10" fill="var(--bad)">bad O, bad D</text>
      <text x={W - P + 8} y={y(0) - 4} textAnchor="end" fontSize="9" fill="var(--faint)">offense →</text>
      <text x={x(0) + 4} y={P - 2} fontSize="9" fill="var(--faint)">↑ defense</text>
      {rows.map((r) => {
        const f = follow.includes(r.team)
        return (
          <a key={r.team} href={href('team', r.team)}>
            <circle cx={x(r.offAdj)} cy={y(-r.defAdj)} r={f ? 5.5 : 4} fill={f ? 'var(--accent)' : 'var(--text2)'} stroke="var(--card)" strokeWidth="1.5" />
            {show(r) && <text x={x(r.offAdj) + 6} y={y(-r.defAdj) + 3.5} fontSize="10" fill="var(--text2)">{r.team}</text>}
          </a>
        )
      })}
    </svg>
  )
}

export function TeamsList() {
  const { data, error } = useData<TeamsTable>('teams.json')
  const { follow } = useFollow()
  const [sort, setSort] = useState<SortKey>('net')
  const [view, setView] = useState<'table' | 'chart'>('table')
  if (error) return <><Header back={false} /><main><ErrorBox msg={error} /></main></>
  if (!data) return <><Header back={false} /><main><Loading /></main></>
  const val = (r: TeamsTable['rows'][number], k: SortKey) =>
    k === 'net' ? r.offAdj - r.defAdj : k === 'defAdj' || k === 'defSucc' ? -(r[k] as number) : (r[k] ?? 0) as number
  const rows = [...data.rows].sort((a, b) => val(b, sort) - val(a, sort))
  const H = ({ k, children }: { k: SortKey; children: string }) => (
    <th><button aria-pressed={sort === k} onClick={() => setSort(k)}>{children}{sort === k ? ' ↓' : ''}</button></th>
  )
  const netMax = Math.max(...data.rows.map((r) => Math.abs(r.offAdj - r.defAdj)))
  return (
    <>
      <Header back={false} />
      <main>
        <h1 style={{ fontSize: 22, margin: '4px 0 8px' }}>Teams</h1>
        <Segmented label="View" value={view} onChange={setView} options={[['table', 'Table'], ['chart', 'Offense vs defense']]} />
        {view === 'chart' ? (
          <section className="card">
            <div className="card-head"><h2>Offense vs defense</h2><InfoButton topic="epa" /></div>
            <p className="cap">EPA per play vs league average, schedule-adjusted. Right = better offense; up = better defense. Tap a team.</p>
            <Quadrant rows={data.rows} follow={follow.teams} />
          </section>
        ) : (
          <section className="card" style={{ padding: '8px 10px', overflowX: 'auto' }}>
            <p className="cap" style={{ padding: '0 4px' }}>EPA/play vs average, schedule-adjusted · tap a header to sort</p>
            <table className="tbl">
              <thead><tr><th>Team</th><H k="net">Net</H><H k="offAdj">Off</H><H k="defAdj">Def</H><H k="offSucc">Off SR</H><H k="proe">PROE</H></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.team}>
                    <td><a href={href('team', r.team)}><b>{r.team}</b>{follow.teams.includes(r.team) && <span style={{ color: 'var(--accent)' }}> ★</span>}<span className="sub">{r.record}</span></a></td>
                    <td className="num"><NetBar v={r.offAdj - r.defAdj} m={netMax} />{fmt('epa', r.offAdj - r.defAdj)}</td>
                    <td className="num" style={{ color: tierColor(ext(r.rk.offAdj)) }}>{fmt('epa', r.offAdj)}<span className="sub">{ordinal(r.rk.offAdj)}</span></td>
                    <td className="num" style={{ color: tierColor(ext(r.rk.defAdj)) }}>{fmt('epa', r.defAdj)}<span className="sub">{ordinal(r.rk.defAdj)}</span></td>
                    <td className="num" style={{ color: tierColor(ext(r.rk.offSucc)) }}>{fmt('pct', r.offSucc)}<span className="sub">{ordinal(r.rk.offSucc)}</span></td>
                    <td className="num" style={{ color: 'var(--text2)' }}>{fmt('pct', r.proe, true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

      </main>
    </>
  )
}

/** Color only the extremes in tables (top/bottom 5); the rank sub-line carries the rest. */
const ext = (r: number) => (r <= 5 ? 'good' : r >= 28 ? 'bad' : 'mid')
function NetBar({ v, m }: { v: number; m: number }) {
  const w = (Math.abs(v) / (m || 1)) * 20
  return (
    <span aria-hidden="true" style={{ display: 'inline-block', position: 'relative', width: 40, height: 8, marginRight: 6, background: 'var(--track)', borderRadius: 4 }}>
      <span style={{ position: 'absolute', top: 0, bottom: 0, left: v >= 0 ? 20 : 20 - w, width: w, background: v >= 0 ? 'var(--good)' : 'var(--bad)', borderRadius: 4 }} />
    </span>
  )
}
const tierColor = (t: string) => (t === 'good' ? 'var(--good)' : t === 'bad' ? 'var(--bad)' : undefined)

export default function TeamPage({ abbr }: { abbr: string }) {
  const { data, error } = useData<TeamView>(`team/${abbr}.json`)
  const [unit, setUnit] = useState<'offense' | 'defense'>('offense')
  const { follow, toggle } = useFollow()
  if (error) return <><Header title={abbr} /><main><ErrorBox msg={error} /></main></>
  if (!data) return <><Header title={abbr} /><main><Loading /></main></>
  const u = data[unit]
  const isOff = unit === 'offense'
  const followed = follow.teams.includes(data.team)
  const upcoming = data.schedule.filter((g) => !g.result)
  const played = data.schedule.filter((g) => g.result)
  return (
    <>
      <Header
        title={data.name}
        sub={data.record}
        right={<button className="iconbtn" aria-label={followed ? 'Unfollow team' : 'Follow team'} aria-pressed={followed} onClick={() => toggle('teams', data.team)} style={{ color: followed ? 'var(--accent)' : undefined }}><Icon name="star" fill={followed} /></button>}
      />
      <main>
        <Segmented label="Unit" value={unit} onChange={setUnit} options={[['offense', 'Offense'], ['defense', 'Defense']]} />

        <section className="card hero">
          <div className="card-head"><h2>Efficiency</h2><InfoButton topic="epa" /></div>
          <div className="grid2" style={{ marginTop: 10 }}>
            {u.eff.map((e, k) => (
              <div key={e.id} className="stat">
                <div className="k">{e.label}</div>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <span className="v" style={{ color: e.tier === 'good' ? 'var(--good)' : e.tier === 'bad' ? 'var(--bad)' : undefined }}>{e.val}</span>
                  <Rank r={e.rank} tier={e.tier} small />
                </div>
                {k === 0 && <div className="d">Adj {ordinal(u.adjRank)} · last 4: {ordinal(u.last4Rank)}</div>}
              </div>
            ))}
          </div>
          <p className="meta" style={{ marginTop: 8 }}>Rank of 32 · schedule faced: {ordinal(u.sos)} toughest</p>
        </section>

        <section className="card">
          <div className="card-head"><h2>Identity</h2><InfoButton topic="proe" /></div>
          <p className="cap">How it plays: style, not good or bad</p>
          <div style={{ marginTop: 6 }}>
            {u.chips.map((c) => c.pos != null
              ? <StyleSlider key={c.id} title={c.title} sub={c.val ?? c.sub} pos={c.pos} lo={c.lo ?? ''} hi={c.hi ?? ''} plain={!['proe', 'opp_early_pass'].includes(c.id)} />
              : <div key={c.id} className="slider"><div><div className="t">{c.title}</div><div className="s">{c.sub}</div></div></div>)}
          </div>
        </section>

        <section className="card">
          <div className="card-head"><h2>{u.trend.title}</h2><InfoButton topic="trend" /></div>
          <LineTrend neutral={/pass rate/i.test(u.trend.title)} points={u.trend.points} league={u.trend.league} unit={u.trend.unit} invert={u.trend.invert} throughWeek={data.throughWeek} />
        </section>

        {isOff ? (
          <>
            <section className="card">
              <div className="card-head"><h2>Pass vs run tendency</h2><InfoButton topic="proe" /></div>
              <p className="cap">Pass rate over expected · violet = passes more, teal = runs more · hatched = under 20 plays</p>
              <ProeGrid cells={data.offense.proe} />
            </section>
            <section className="card">
              <div className="card-head"><h2>Where {data.team} gains</h2><InfoButton topic="zones" /></div>
              <p className="cap" style={{ marginBottom: 8 }}>Rank of 32 in EPA per play · bar = share of attempts</p>
              <ZoneGrid zones={data.offense.zones} shareOf={data.team} verb="gains" />
              <div style={{ marginTop: 12 }}><GapStrip gaps={data.offense.gaps} shareOf={data.team} verb="gains" /></div>
            </section>
          </>
        ) : (
          <section className="card">
            <div className="card-head"><h2>Where opponents gain</h2><InfoButton topic="zones" /></div>
            <p className="cap" style={{ marginBottom: 8 }}>Rank of 32 defending each area · bar = share of opponents' attempts</p>
            <ZoneGrid zones={data.defense.zones} shareOf="opponents" />
            <div style={{ marginTop: 12 }}><GapStrip gaps={data.defense.gaps} shareOf="opponents" /></div>
          </section>
        )}

        {upcoming.length > 0 && (
          <section className="card">
            <h2>Upcoming</h2>
            <p className="cap">Chip = opponent's {isOff ? 'defense' : 'offense'} rank · blue = weak unit</p>
            {upcoming.map((g) => {
              const rk = isOff ? g.oppDefRank : g.oppOffRank
              return (
                <a key={g.game_id} className="list-link" href={href('matchup', g.game_id)}>
                  <span className="small" style={{ width: 40, whiteSpace: 'nowrap' }}>Wk {g.week}</span>
                  <span className="grow"><b>{g.home ? 'vs' : '@'} {g.opp}</b></span>
                  <Rank r={rk} tier={oppTier(rk)} small />
                </a>
              )
            })}
          </section>
        )}

        {played.length > 0 && (
          <section className="card">
            <h2>Results</h2>
            <ResultStrip
              games={played.map((g) => ({ key: g.game_id, res: g.result, tag: String(g.week), opp: g.opp, home: g.home, href: href('team', g.opp) }))}
              label={(g) => `Wk ${g.tag} ${g.home ? 'vs' : '@'} ${g.opp}: ${g.res}`}
            />
          </section>
        )}
      </main>
    </>
  )
}
