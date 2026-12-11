import { useState } from 'react'
import { GapStrip, LineTrend, ProeGrid, ZoneGrid } from '../charts'
import { href, ordinal, rankTier, useData, useFollow } from '../lib'
import type { Meta, TeamView } from '../types'
import { ErrorBox, Header, Icon, InfoButton, Loading, Rank, Segmented } from '../ui'

export function TeamsList() {
  const { data: meta, error } = useData<Meta>('meta.json')
  const { follow } = useFollow()
  if (error) return <><Header back={false} /><main><ErrorBox msg={error} /></main></>
  if (!meta) return <><Header back={false} /><main><Loading /></main></>
  const ids = Object.keys(meta.teams).sort((a, b) => meta.teams[a].localeCompare(meta.teams[b]))
  const sorted = [...ids.filter((t) => follow.teams.includes(t)), ...ids.filter((t) => !follow.teams.includes(t))]
  return (
    <>
      <Header back={false} />
      <main>
        <h1 style={{ fontSize: 22, margin: '4px 0 12px' }}>Teams</h1>
        <div className="card" style={{ padding: '4px 14px' }}>
          {sorted.map((t) => (
            <a key={t} className="list-link" href={href('team', t)}>
              <b style={{ width: 44 }}>{t}</b>
              <span className="grow">{meta.teams[t]}</span>
              {follow.teams.includes(t) && <span style={{ color: 'var(--accent)' }}><Icon name="star" size={16} fill /></span>}
              <span className="small">{meta.records[t]}</span>
              <span className="chev">›</span>
            </a>
          ))}
        </div>
      </main>
    </>
  )
}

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
        sub={`${data.record} · through Week ${data.throughWeek}`}
        right={<button className="iconbtn" aria-label={followed ? 'Unfollow team' : 'Follow team'} aria-pressed={followed} onClick={() => toggle('teams', data.team)} style={{ color: followed ? 'var(--accent)' : undefined }}><Icon name="star" fill={followed} /></button>}
      />
      <main>
        <Segmented label="Unit" value={unit} onChange={setUnit} options={[['offense', 'Offense'], ['defense', 'Defense']]} />

        <section className="card">
          <h2>Identity</h2>
          <p className="cap">How this {isOff ? 'offense' : 'defense'} plays, regardless of results. Teal and violet are style, not good or bad.</p>
          <div className="grid2" style={{ marginTop: 8 }}>
            {u.chips.map((c) => (
              <div key={c.id} className="stat">
                <div style={{ fontWeight: 700 }}>{c.title}</div>
                <div className="small">{c.sub}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="card-head"><h2>Efficiency</h2><InfoButton topic="epa" /></div>
          <p className="cap">Rank among 32 {isOff ? 'offenses' : 'defenses'} (1st = best). Season, garbage time excluded.</p>
          <div className="grid2" style={{ marginTop: 8 }}>
            {u.eff.map((e) => (
              <div key={e.id} className="stat">
                <div className="small">{e.label}</div>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <span style={{ fontWeight: 700, fontSize: 18 }}>{e.val}</span>
                  <Rank r={e.rank} tier={e.tier} small />
                </div>
              </div>
            ))}
          </div>
          <div className="small" style={{ marginTop: 10 }}>
            EPA/play rank: <b>{ordinal(u.adjRank)}</b> after schedule adjustment · <b>{ordinal(u.last4Rank)}</b> over the last 4 games · schedule faced: {ordinal(u.sos)} toughest.
          </div>
        </section>

        <section className="card">
          <div className="card-head"><h2>{u.trend.title}</h2><InfoButton topic="trend" /></div>
          <p className="cap">{u.trend.sub}</p>
          <LineTrend points={u.trend.points} league={u.trend.league} unit={u.trend.unit} invert={u.trend.invert} throughWeek={data.throughWeek} />
        </section>

        {isOff ? (
          <>
            <section className="card">
              <div className="card-head"><h2>Pass vs run tendency</h2><InfoButton topic="proe" /></div>
              <p className="cap">Pass rate over expected by down and distance. Violet = passes more than a typical team would; teal = runs more. Neutral game script only.</p>
              <ProeGrid cells={data.offense.proe} />
            </section>
            <section className="card">
              <div className="card-head"><h2>Where {data.team} gains</h2><InfoButton topic="zones" /></div>
              <p className="cap">Each cell is {data.team}'s rank among 32 offenses in EPA per attempt to that area (blue = among the best). % = share of {data.team}'s attempts.</p>
              <ZoneGrid zones={data.offense.zones} shareOf={data.team} verb="gains" />
              <div style={{ marginTop: 12 }}><GapStrip gaps={data.offense.gaps} shareOf={data.team} verb="gains" /></div>
            </section>
          </>
        ) : (
          <section className="card">
            <div className="card-head"><h2>Where opponents gain</h2><InfoButton topic="zones" /></div>
            <p className="cap">Each cell is {data.team}'s rank among 32 defenses in that area (orange = gives up a lot). % = share of opponents' attempts that go there.</p>
            <ZoneGrid zones={data.defense.zones} shareOf="opponents" />
            <div style={{ marginTop: 12 }}><GapStrip gaps={data.defense.gaps} shareOf="opponents" /></div>
          </section>
        )}

        {upcoming.length > 0 && (
          <section className="card">
            <h2>Upcoming</h2>
            <p className="cap">Opponent ranks in EPA/play: their offense / their defense.</p>
            {upcoming.map((g) => (
              <a key={g.game_id} className="list-link" href={href('matchup', g.game_id)}>
                <span className="small" style={{ width: 40, whiteSpace: 'nowrap' }}>Wk {g.week}</span>
                <span className="grow"><b>{g.home ? 'vs' : '@'} {g.opp}</b></span>
                <Rank r={g.oppOffRank} tier={rankTier(g.oppOffRank)} small />
                <Rank r={g.oppDefRank} tier={rankTier(g.oppDefRank)} small />
                <span className="chev">›</span>
              </a>
            ))}
          </section>
        )}

        <section className="card">
          <h2>Results</h2>
          {played.slice().reverse().map((g) => (
            <a key={g.game_id} className="list-link" href={href('team', g.opp)}>
              <span className="small" style={{ width: 40, whiteSpace: 'nowrap' }}>Wk {g.week}</span>
              <span className="grow">{g.home ? 'vs' : '@'} {g.opp}</span>
              <span style={{ fontWeight: 600, color: g.result?.startsWith('W') ? 'var(--good)' : g.result?.startsWith('L') ? 'var(--bad)' : undefined }}>{g.result}</span>
            </a>
          ))}
        </section>
      </main>
    </>
  )
}
