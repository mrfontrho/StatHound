import { href, kickoff, ordinal, rankTier, useData, useFollow, useLocalFlag } from '../lib'
import type { Meta, Week as WeekT, WeekGame } from '../types'
import { ErrorBox, Header, Icon, Loading, Rank } from '../ui'

function GapLine({ g }: { g: WeekGame }) {
  return (
    <div className="row" style={{ fontSize: 13 }}>
      <span className="grow">{g.gap.label}</span>
      <Rank r={g.gap.oRank} tier={rankTier(g.gap.oRank)} small />
      <span className="small">vs</span>
      <Rank r={g.gap.dRank} tier={rankTier(g.gap.dRank)} small />
    </div>
  )
}

export default function WeekPage({ week }: { week?: number }) {
  const { data: meta, error: me } = useData<Meta>('meta.json')
  const wk = week ?? meta?.upcomingWeek ?? null
  const { data, error } = useData<WeekT>(wk ? `week/${wk}.json` : null)
  const [tips, setTips] = useLocalFlag('sh-tips', true)
  const { follow } = useFollow()
  if (me || error) return <><Header back={false} /><main><ErrorBox msg={me || error || ''} /></main></>
  if (!meta || !data) return <><Header back={false} /><main><Loading /></main></>
  const idx = meta.weeks.indexOf(data.week)
  const pinned = data.games.find((g) => g.game_id === data.pinned)!
  const followedTeams = data.games.filter((g) => follow.teams.includes(g.away) || follow.teams.includes(g.home))
  return (
    <>
      <Header back={false} />
      <main>
        {tips && (
          <section className="card accent">
            <div className="card-head">
              <h2>New here? Three things to know</h2>
              <button className="iconbtn" aria-label="Dismiss tips" onClick={() => setTips(false)}><Icon name="close" size={18} /></button>
            </div>
            <ul className="explain" style={{ fontSize: 13, marginTop: 8 }}>
              <li><span className="rk good sm">4th</span><span><b>Blue = better than average, orange = worse.</b> Grey is middle-of-pack or a usage stat.</span></li>
              <li><span className="rk mid sm">1st</span><span><b>Team ranks run 1st–32nd</b> (1st = best). Players get percentiles vs their position.</span></li>
              <li><span style={{ color: 'var(--muted)' }}><Icon name="info" size={20} /></span><span>Tap <b>ⓘ</b> on any chart for a quick "how to read".</span></li>
            </ul>
            <a className="link" href={href('learn')} style={{ display: 'inline-block', marginTop: 10, padding: '6px 0' }}>Open the Learn tab →</a>
          </section>
        )}

        <div className="row" style={{ justifyContent: 'space-between' }}>
          <a className="iconbtn" aria-label="Previous week" href={idx > 0 ? href('week', meta.weeks[idx - 1]) : undefined} style={{ opacity: idx > 0 ? 1 : 0.3, border: '1px solid var(--line2)' }}>‹</a>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontWeight: 700, fontSize: 18 }}>Week {data.week} matchups</div>
            <div className="small">{data.games.length} games · ranks through Week {data.throughWeek}</div>
          </div>
          <a className="iconbtn" aria-label="Next week" href={idx < meta.weeks.length - 1 ? href('week', meta.weeks[idx + 1]) : undefined} style={{ opacity: idx < meta.weeks.length - 1 ? 1 : 0.3, border: '1px solid var(--line2)' }}>›</a>
        </div>

        <h2 className="section-title">Biggest mismatch this week</h2>
        <a className="card accent game" href={href('matchup', pinned.game_id)}>
          <div className="teams"><span><b style={{ fontSize: 20 }}>{pinned.away}</b> <span className="small">{pinned.awayRecord} at</span> <b style={{ fontSize: 20 }}>{pinned.home}</b> <span className="small">{pinned.homeRecord}</span></span></div>
          <div className="small">{kickoff(pinned.gameday, pinned.gametime, pinned.weekday)}{pinned.line ? ` · Line: ${pinned.line}` : ''}</div>
          <div className="small" style={{ marginTop: 4 }}>Largest gap between an offense's rank and the defense it faces:</div>
          <GapLine g={pinned} />
          <span className="link">Open matchup →</span>
        </a>

        {data.featured.length > 0 && (
          <section className="card">
            <h2>Players facing a weak spot</h2>
            <p className="cap">Strong player percentile at his position + an opponent that ranks low against that position.</p>
            <div style={{ marginTop: 6 }}>
              {data.featured.map((p) => (
                <a key={p.id} className="list-link" href={href('player', p.id)}>
                  <div className="grow">
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{p.name} <span className="small">{p.pos} · {p.team} vs {p.oppTeam}</span></div>
                    <div className="small" style={{ color: 'var(--text2)' }}>{p.stat}</div>
                    <div className="small" style={{ color: 'var(--text2)' }}>{p.opp}</div>
                  </div>
                  <Rank tier={p.oppTier} small>{`Opp ${ordinal(p.oppRank)}`}</Rank>
                  <span className="chev">›</span>
                </a>
              ))}
            </div>
          </section>
        )}

        {followedTeams.length > 0 && <h2 className="section-title">Teams you follow</h2>}
        {followedTeams.map((g) => <GameCard key={g.game_id} g={g} />)}

        <h2 className="section-title">All games</h2>
        {data.games.map((g) => <GameCard key={g.game_id} g={g} />)}
        <p className="note">Lines are market point spreads and totals from nflverse schedules, shown as context when available.</p>
      </main>
    </>
  )
}

function GameCard({ g }: { g: WeekGame }) {
  return (
    <a className="card game" href={href('matchup', g.game_id)} style={{ padding: '12px 14px' }}>
      <div className="teams">
        <span><b>{g.away}</b> <span className="small">{g.awayRecord} @</span> <b>{g.home}</b> <span className="small">{g.homeRecord}</span></span>
        <span className="small">{kickoff(g.gameday, g.gametime, g.weekday).split(' · ')[0]}</span>
      </div>
      <GapLine g={g} />
      {g.line && <div className="small" style={{ fontSize: 11 }}>Line: {g.line}</div>}
    </a>
  )
}
