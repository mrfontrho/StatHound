import { useState } from 'react'
import { LineTrend, ResultStrip, StyleSlider } from '../charts'
import { ZoneBars } from '../court'
import { fmt, href, oppTierN, ordinal, rankTierN, useData, useFollow } from '../lib'
import { ErrorBox, Header, Icon, InfoButton, Loading, Rank, Segmented } from '../ui'
import { dayLabel } from './Home'
import type { NbaTeam, NbaTeamsTable } from './types'

const N = 30
const tierColor = (t: string) => (t === 'good' ? 'var(--good)' : t === 'bad' ? 'var(--bad)' : undefined)
type SortKey = 'adjNet' | 'offAdj' | 'defAdj' | 'pace' | 'three'

function Quadrant({ rows, follow }: { rows: NbaTeamsTable['rows']; follow: string[] }) {
  const W = 340, H = 300, P = 26
  const xs = rows.map((r) => r.offAdj), ys = rows.map((r) => -r.defAdj)
  const m = Math.max(...xs.map(Math.abs), ...ys.map(Math.abs)) * 1.15
  const x = (v: number) => P + ((v + m) / (2 * m)) * (W - 2 * P)
  const y = (v: number) => H - P - ((v + m) / (2 * m)) * (H - 2 * P)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label="Offense versus defense rating for all 30 teams">
      <line x1={x(0)} x2={x(0)} y1={P - 10} y2={H - P} stroke="var(--line2)" />
      <line x1={P} x2={W - P + 10} y1={y(0)} y2={y(0)} stroke="var(--line2)" />
      <text x={W - P} y={P - 12} textAnchor="end" fontSize="10" fill="var(--good)">good O, good D</text>
      <text x={P} y={P - 12} fontSize="10" fill="var(--muted)">good D only</text>
      <text x={W - P} y={H - 6} textAnchor="end" fontSize="10" fill="var(--muted)">good O only</text>
      <text x={P} y={H - 6} fontSize="10" fill="var(--bad)">bad O, bad D</text>
      <text x={W - P + 8} y={y(0) - 4} textAnchor="end" fontSize="9" fill="var(--faint)">offense →</text>
      <text x={x(0) + 4} y={P - 2} fontSize="9" fill="var(--faint)">↑ defense</text>
      {/* diagonal net-rating guides: +5 and −5 */}
      {[5, -5].map((k) => <line key={k} x1={x(-m)} y1={y(-m + k)} x2={x(m)} y2={y(m + k)} stroke="var(--line)" strokeDasharray="3 3" />)}
      {rows.map((r) => {
        const f = follow.includes('nba:' + r.team)
        return (
          <a key={r.team} href={href('nba', 'team', r.team)}>
            <circle cx={x(r.offAdj)} cy={y(-r.defAdj)} r={f ? 5 : 3.5} fill={f ? 'var(--accent)' : 'var(--text2)'} />
            <text x={x(r.offAdj) + 5} y={y(-r.defAdj) + 3} fontSize="9" fill="var(--text2)">{r.team}</text>
          </a>
        )
      })}
    </svg>
  )
}

export function NbaTeamsList() {
  const { data, error } = useData<NbaTeamsTable>('nba/teams.json')
  const { follow } = useFollow()
  const [sort, setSort] = useState<SortKey>('adjNet')
  const [view, setView] = useState<'table' | 'chart'>('table')
  if (error) return <><Header back={false} /><main><ErrorBox msg={error} /></main></>
  if (!data) return <><Header back={false} /><main><Loading /></main></>
  const val = (r: NbaTeamsTable['rows'][number], k: SortKey) => (k === 'defAdj' ? -r.defAdj : r[k])
  const rows = [...data.rows].sort((a, b) => val(b, sort) - val(a, sort))
  const H = ({ k, children }: { k: SortKey; children: string }) => (
    <th><button aria-pressed={sort === k} onClick={() => setSort(k)}>{children}{sort === k ? ' ↓' : ''}</button></th>
  )
  return (
    <>
      <Header back={false} />
      <main>
        <h1 style={{ fontSize: 22, margin: '4px 0 8px' }}>NBA teams</h1>
        <Segmented label="View" value={view} onChange={setView} options={[['table', 'Table'], ['chart', 'Offense vs defense']]} />
        {view === 'chart' ? (
          <section className="card">
            <div className="card-head"><h2>Offense vs defense</h2><InfoButton topic="nba-ratings" /></div>
            <p className="cap">Pts/100 vs league, schedule-adjusted · right = better O, up = better D</p>
            <Quadrant rows={data.rows} follow={follow.teams} />
          </section>
        ) : (
          <section className="card" style={{ padding: '8px 10px', overflowX: 'auto' }}>
            <p className="cap" style={{ padding: '0 4px' }}>Pts/100 vs league, schedule-adjusted · tap a header to sort</p>
            <table className="tbl">
              <thead><tr><th>Team</th><H k="adjNet">Net</H><H k="offAdj">Off</H><H k="defAdj">Def</H><H k="pace">Pace</H><H k="three">3PA%</H></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.team}>
                    <td><a href={href('nba', 'team', r.team)}><b>{r.team}</b>{follow.teams.includes('nba:' + r.team) && <span style={{ color: 'var(--accent)' }}> ★</span>}<span className="sub">{r.record}</span></a></td>
                    <td className="num" style={{ color: tierColor(r.rk.adjNet <= 5 ? 'good' : r.rk.adjNet >= 26 ? 'bad' : 'mid') }}>{fmt('rtg', r.adjNet, true)}<span className="sub">{ordinal(r.rk.adjNet)}</span></td>
                    <td className="num" style={{ color: tierColor(r.rk.offAdj <= 5 ? 'good' : r.rk.offAdj >= 26 ? 'bad' : 'mid') }}>{fmt('rtg', r.offAdj, true)}<span className="sub">{ordinal(r.rk.offAdj)}</span></td>
                    <td className="num" style={{ color: tierColor(r.rk.defAdj <= 5 ? 'good' : r.rk.defAdj >= 26 ? 'bad' : 'mid') }}>{fmt('rtg', r.defAdj, true)}<span className="sub">{ordinal(r.rk.defAdj)}</span></td>
                    <td className="num" style={{ color: 'var(--text2)' }}>{r.pace.toFixed(1)}</td>
                    <td className="num" style={{ color: 'var(--text2)' }}>{fmt('pct', r.three)}</td>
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

export default function NbaTeamPage({ abbr }: { abbr: string }) {
  const { data, error } = useData<NbaTeam>(`nba/team/${abbr}.json`)
  const [unit, setUnit] = useState<'offense' | 'defense'>('offense')
  const { follow, toggle } = useFollow()
  if (error) return <><Header title={abbr} /><main><ErrorBox msg={error} /></main></>
  if (!data) return <><Header title={abbr} /><main><Loading /></main></>
  const u = data[unit]
  const isOff = unit === 'offense'
  const key = 'nba:' + data.team
  const followed = follow.teams.includes(key)
  return (
    <>
      <Header title={data.name} sub={`${data.record} · through ${dayLabel(data.through)}`}
        right={<button className="iconbtn" aria-label={followed ? 'Unfollow team' : 'Follow team'} aria-pressed={followed} onClick={() => toggle('teams', key)} style={{ color: followed ? 'var(--accent)' : undefined }}><Icon name="star" fill={followed} /></button>} />
      <main>
        <section className="card hero">
          <div className="card-head"><h2>Net rating</h2><InfoButton topic="nba-ratings" /></div>
          <div className="grid2" style={{ marginTop: 10 }}>
            <div className="stat"><div className="k">Season</div><div className="row" style={{ justifyContent: 'space-between' }}><span className="v" style={{ color: tierColor(rankTierN(data.netRank, N)) }}>{data.net}</span><Rank r={data.netRank} tier={rankTierN(data.netRank, N)} small /></div></div>
            <div className="stat"><div className="k">Schedule-adj.</div><div className="row" style={{ justifyContent: 'space-between' }}><span className="v" style={{ color: tierColor(rankTierN(data.adjNetRank, N)) }}>{data.adjNet}</span><Rank r={data.adjNetRank} tier={rankTierN(data.adjNetRank, N)} small /></div></div>
          </div>
          <div style={{ marginTop: 12 }}>
            <LineTrend fill points={data.trend.points} league={0} unit="rtg" invert={false} throughWeek={Math.max(...data.trend.points.map((p) => p.week), 1)} xLabel="Game" leagueLabel="Even" />
          </div>
          <p className="meta" style={{ marginTop: 4 }}>5-game rolling net · last 10: {ordinal(data.net10Rank)} · schedule: {ordinal(data.sosRank)} toughest</p>
        </section>

        <Segmented label="Unit" value={unit} onChange={setUnit} options={[['offense', 'Offense'], ['defense', 'Defense']]} />

        <section className="card">
          <h2>Identity</h2>
          <p className="cap">How it plays: style, not good or bad</p>
          <div style={{ marginTop: 6 }}>
            {u.chips.map((c) => c.pos != null
              ? <StyleSlider key={c.id} title={c.title} sub={c.sub.split(' · ')[0]} pos={c.pos} lo={c.lo ?? ''} hi={c.hi ?? ''} plain={!/three/.test(c.id)} />
              : <div key={c.id} className="slider"><div><div className="t">{c.title}</div><div className="s">{c.sub}</div></div></div>)}
          </div>
        </section>

        <section className="card">
          <div className="card-head"><h2>Four factors</h2><InfoButton topic="nba-factors" /></div>
          <div className="grid2" style={{ marginTop: 10 }}>
            {u.eff.map((e) => (
              <div key={e.id} className="stat">
                <div className="k">{isOff ? e.label : e.id === 'drtg' ? 'Defensive rating' : 'Opp. ' + e.label.toLowerCase()}</div>
                <div className="row" style={{ justifyContent: 'space-between' }}><span style={{ fontWeight: 700, fontSize: 20 }}>{e.val}</span><Rank r={e.rank} tier={e.tier} small /></div>
              </div>
            ))}
          </div>
          <p className="meta" style={{ marginTop: 8 }}>Rank of {N} · rating adj. {ordinal(u.adjRank)} · last 10: {ordinal(u.last10Rank)}</p>
        </section>

        <section className="card">
          <div className="card-head"><h2>{isOff ? `Where ${data.team} shoots` : `Where opponents shoot on ${data.team}`}</h2><InfoButton topic="nba-court" /></div>
          <p className="cap">{isOff ? 'Length = shot share · color = pts/shot vs league' : 'Length = opponent shot share · color = pts/shot allowed vs league'}</p>
          <ZoneBars zones={u.zones} goodWhen={isOff ? 'high' : 'low'} who={data.team} shareLabel={isOff ? 'Shot share' : 'Opp. share'} ppsLabel={isOff ? 'Pts/shot' : 'Allowed'} showRank nTeams={N} />
        </section>

        {data.out.length > 0 && (
          <section className="card">
            <h2>Recently out</h2>
            <p className="cap">Regulars missing from the latest box scores · not an injury report</p>
            {data.out.map((p) => (
              <a key={p.id} className="list-link" href={href('nba', 'player', p.id)}>
                <div className="grow"><div className="t1">{p.name}</div><div className="t2">{p.txt}</div></div>
              </a>
            ))}
          </section>
        )}

        {data.upcoming.length > 0 && (
          <section className="card">
            <h2>Upcoming</h2>
            <p className="cap">Chip = opponent's net-rating rank · blue = weaker opponent</p>
            {data.upcoming.map((g) => (
              <a key={g.game_id} className="list-link" href={href('nba', 'game', g.game_id)}>
                <span className="small" style={{ width: 70, whiteSpace: 'nowrap' }}>{dayLabel(g.date).replace(/^\w+, /, '')}</span>
                <span className="grow"><b>{g.home ? 'vs' : '@'} {g.opp}</b>{g.rest === 0 && <span className="chip" style={{ marginLeft: 6, fontSize: 11, padding: '1px 6px' }}>B2B</span>}</span>
                <Rank r={g.oppNetRank} tier={oppTierN(g.oppNetRank, N)} small />
              </a>
            ))}
          </section>
        )}

        {data.results.length > 0 && (
          <section className="card">
            <h2>Results</h2>
            <ResultStrip
              games={data.results.slice().reverse().map((g) => ({ key: g.game_id, res: g.result, tag: new Date(g.date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), opp: g.opp, home: g.home, href: href('nba', 'team', g.opp) }))}
              label={(g) => `${g.tag} ${g.home ? 'vs' : '@'} ${g.opp}: ${g.res}`}
            />
          </section>
        )}
      </main>
    </>
  )
}
