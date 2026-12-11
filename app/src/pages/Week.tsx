import { href, kickoff, oppTier, ordinal, rankTier, useData, useFollow, useLocalFlag } from '../lib'
import type { Edge, Meta, Week as WeekT, WeekGame } from '../types'
import { ErrorBox, Header, Icon, InfoButton, Loading, Rank } from '../ui'

/** One offense-vs-defense line, from the offense's point of view (blue = good for that offense). */
function EdgeLine({ e }: { e: Edge }) {
  return (
    <div className="row" style={{ fontSize: 13, gap: 6 }}>
      <span className="grow"><b>{e.off}</b> offense vs <b>{e.def}</b> D</span>
      <Rank r={e.o} tier={rankTier(e.o)} small />
      <span className="small">vs</span>
      <Rank r={e.d} tier={oppTier(e.d)} small />
    </div>
  )
}

function Spotlight({ g, kind }: { g: WeekGame; kind: 'mismatch' | 'clash' }) {
  // mismatch: the side with the largest edge; clash: the side where offense and defense are both strong (smallest edge)
  const e = g.edges.reduce((a, b) => (kind === 'clash' ? (a.o + a.d <= b.o + b.d ? a : b) : (a.edge >= b.edge ? a : b)))
  return (
    <a className="card accent game" href={href('matchup', g.game_id)}>
      <div className="teams">
        <span><b style={{ fontSize: 19 }}>{g.away}</b> <span className="small">{g.awayRecord} at</span> <b style={{ fontSize: 19 }}>{g.home}</b> <span className="small">{g.homeRecord}</span></span>
        <span className="chev">›</span>
      </div>
      <div className="small">{kickoff(g.gameday, g.gametime, g.weekday)}{g.line ? ` · ${g.line}` : ''}</div>
      {kind === 'clash' && <div style={{ fontSize: 13, marginTop: 6, fontWeight: 600 }}>Strength vs strength</div>}
      <div style={{ fontSize: 13, marginTop: 6 }}>
        <b>{e.off}</b> offense: {e.oVal} EPA/play vs average ({ordinal(e.o)} of 32)<br />
        <b>{e.def}</b> defense: {e.dVal} EPA/play allowed vs average ({ordinal(e.d)} of 32)
      </div>
    </a>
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
  const byId = new Map(data.games.map((g) => [g.game_id, g]))
  const spot = (data.spotlight ?? [{ game_id: data.pinned, kind: 'mismatch' as const }]).filter((s) => byId.has(s.game_id))
  const spotIds = new Set(spot.map((s) => s.game_id))
  const followedTeams = data.games.filter((g) => follow.teams.includes(g.away) || follow.teams.includes(g.home))
  const rest = data.games.filter((g) => !spotIds.has(g.game_id))
  return (
    <>
      <Header back={false} />
      <main>
        {tips && (
          <section className="card accent">
            <div className="card-head">
              <h2>New here? Four things to know</h2>
              <button className="iconbtn" aria-label="Dismiss tips" onClick={() => setTips(false)}><Icon name="close" size={18} /></button>
            </div>
            <ul className="explain" style={{ fontSize: 13, marginTop: 8 }}>
              <li><span className="rk good sm">4th</span><span><b>Blue = good news for the team or player you're looking at; orange = bad news.</b> Grey is middle-of-pack or a usage stat.</span></li>
              <li><span className="rk mid sm">1st</span><span><b>Ranks run 1st–32nd per unit, 1st = best.</b> A defense ranked 32nd is the worst defense, so it shows <b>blue</b> next to the offense facing it.</span></li>
              <li><span className="rk role sm">95</span><span>Players get <b>percentiles</b> vs their position (95 = better than 95%).</span></li>
              <li><span style={{ color: 'var(--muted)' }}><Icon name="info" size={20} /></span><span>Tap <b>ⓘ</b> on any card for a quick "how to read".</span></li>
            </ul>
          </section>
        )}

        <nav className="weekchips" aria-label="Week">
          {meta.weeks.map((w) => <a key={w} href={href('week', w)} aria-current={w === data.week ? 'page' : undefined}>Wk {w}</a>)}
        </nav>
        <div className="small" style={{ marginBottom: 4 }}>Week {data.week} · {data.games.length} games · all stats through Week {data.throughWeek}</div>

        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 className="section-title">Biggest mismatches</h2>
          <InfoButton topic="matchup" />
        </div>
        <p className="note" style={{ marginTop: -4 }}>Largest gap between an offense's EPA per play and the defense it faces, both adjusted for schedule, garbage time excluded.</p>
        {spot.map((s) => <Spotlight key={s.game_id} g={byId.get(s.game_id)!} kind={s.kind} />)}

        {data.featured.length > 0 && (
          <section className="card">
            <h2>Efficient players vs a weak spot</h2>
            <p className="cap">Top 40% at their position in efficiency, with a big role, facing a bottom-third defense at that position. One per team.</p>
            <div style={{ marginTop: 6 }}>
              {data.featured.map((p) => (
                <a key={p.id} className="list-link" href={href('player', p.id)}>
                  <div className="grow">
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{p.name} <span className="small">{p.pos} · {p.team} vs {p.oppTeam}</span></div>
                    <div className="small" style={{ color: 'var(--text2)' }}>{p.stat}</div>
                    <div className="small" style={{ color: 'var(--text2)' }}>{p.opp}</div>
                  </div>
                  <span className="chev">›</span>
                </a>
              ))}
            </div>
          </section>
        )}

        {followedTeams.length > 0 && <h2 className="section-title">Teams you follow</h2>}
        {followedTeams.map((g) => <GameCard key={g.game_id} g={g} />)}

        <h2 className="section-title">Other games</h2>
        <p className="note" style={{ marginTop: -4 }}>Each line: offense rank vs the defense it faces (EPA/play, schedule-adjusted). Blue = good for that offense.</p>
        {rest.map((g) => <GameCard key={g.game_id} g={g} />)}
        <p className="note">Lines are market point spreads and totals from nflverse schedules, shown as context.</p>
      </main>
    </>
  )
}

function GameCard({ g }: { g: WeekGame }) {
  return (
    <a className={`card game${g.final ? ' final' : ''}`} href={href('matchup', g.game_id)} style={{ padding: '12px 14px' }}>
      <div className="teams">
        <span><b>{g.away}</b> <span className="small">{g.awayRecord} @</span> <b>{g.home}</b> <span className="small">{g.homeRecord}</span></span>
        <span className="small">{g.final ? `Final · ${g.final}` : kickoff(g.gameday, g.gametime, g.weekday).split(' · ')[0]}</span>
      </div>
      {g.edges.map((e) => <EdgeLine key={e.off} e={e} />)}
      {g.line && <div className="small" style={{ fontSize: 11 }}>Line: {g.line}</div>}
    </a>
  )
}
