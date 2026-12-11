import { href, oppTierN, ordinal, rankTierN, useData, useFollow, useLocalFlag } from '../lib'
import { ErrorBox, Header, Icon, InfoButton, Loading, Rank } from '../ui'
import type { NbaDay, NbaDayGame, NbaEdge, NbaMeta } from './types'

const N = 30
export const tipTime = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }) + ' ET'
export const dayLabel = (d: string, today?: string) => {
  const dt = new Date(d + 'T12:00:00')
  const base = dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
  if (!today) return base
  const diff = Math.round((dt.getTime() - new Date(today + 'T12:00:00').getTime()) / 86400000)
  return diff === 0 ? `Today · ${base}` : diff === 1 ? `Tomorrow · ${base}` : base
}

function EdgeLine({ e }: { e: NbaEdge }) {
  return (
    <div className="row" style={{ fontSize: 13, gap: 6 }}>
      <span className="grow"><b>{e.off}</b> offense vs <b>{e.def}</b> D</span>
      <Rank r={e.o} tier={rankTierN(e.o, N)} small />
      <span className="small">vs</span>
      <Rank r={e.d} tier={oppTierN(e.d, N)} small />
    </div>
  )
}

function Spotlight({ g, kind }: { g: NbaDayGame; kind: 'mismatch' | 'clash' }) {
  const e = g.edges.reduce((a, b) => (kind === 'clash' ? (a.o + a.d <= b.o + b.d ? a : b) : (a.edge >= b.edge ? a : b)))
  return (
    <a className="card accent game" href={href('nba', 'game', g.game_id)}>
      <div className="teams">
        <span><b style={{ fontSize: 19 }}>{g.away}</b> <span className="small">{g.awayRecord} at</span> <b style={{ fontSize: 19 }}>{g.home}</b> <span className="small">{g.homeRecord}</span></span>
        <span className="chev">›</span>
      </div>
      <div className="small">{tipTime(g.start)}{g.b2b.length > 0 ? ` · back-to-back: ${g.b2b.join(', ')}` : ''}</div>
      {kind === 'clash' && <div style={{ fontSize: 13, marginTop: 6, fontWeight: 600 }}>Strength vs strength</div>}
      <div style={{ fontSize: 13, marginTop: 6 }}>
        <b>{e.off}</b> offense: {e.oVal} pts/100 vs average ({ordinal(e.o)} of {N})<br />
        <b>{e.def}</b> defense: {e.dVal} pts/100 allowed vs average ({ordinal(e.d)} of {N})
      </div>
    </a>
  )
}

function GameCard({ g }: { g: NbaDayGame }) {
  return (
    <a className="card game" href={href('nba', 'game', g.game_id)} style={{ padding: '12px 14px' }}>
      <div className="teams">
        <span><b>{g.away}</b> <span className="small">{g.awayRecord} @</span> <b>{g.home}</b> <span className="small">{g.homeRecord}</span></span>
        <span className="small">{tipTime(g.start)}</span>
      </div>
      {g.edges.map((e) => <EdgeLine key={e.off} e={e} />)}
      {g.b2b.length > 0 && <div className="small" style={{ fontSize: 11 }}>Back-to-back: {g.b2b.join(', ')}</div>}
    </a>
  )
}

export default function NbaHome({ date }: { date?: string }) {
  const { data: meta, error: me } = useData<NbaMeta>('nba/meta.json')
  const day = date ?? meta?.days[0] ?? null
  const { data, error } = useData<NbaDay>(day ? `nba/day/${day}.json` : null)
  const [tips, setTips] = useLocalFlag('sh-nba-tips', true)
  const { follow } = useFollow()
  if (me || error) return <><Header back={false} /><main><ErrorBox msg={me || error || ''} /></main></>
  if (!meta) return <><Header back={false} /><main><Loading /></main></>
  if (!day) return <><Header back={false} /><main><section className="card"><h2>No upcoming games</h2><p className="cap">The schedule has no games in the next few days.</p></section></main></>
  if (!data) return <><Header back={false} /><main><Loading /></main></>
  const byId = new Map(data.games.map((g) => [g.game_id, g]))
  const spotIds = new Set(data.spotlight.map((s) => s.game_id))
  const mine = data.games.filter((g) => follow.teams.includes('nba:' + g.away) || follow.teams.includes('nba:' + g.home))
  return (
    <>
      <Header back={false} />
      <main>
        {tips && (
          <section className="card accent">
            <div className="card-head">
              <h2>Reading the NBA side</h2>
              <button className="iconbtn" aria-label="Dismiss tips" onClick={() => setTips(false)}><Icon name="close" size={18} /></button>
            </div>
            <ul className="explain" style={{ fontSize: 13, marginTop: 8 }}>
              <li><span className="rk good sm">4th</span><span><b>Same colors as NFL:</b> blue = good news for the team or player on screen, orange = bad news. Ranks run 1st–30th.</span></li>
              <li><span className="rk mid sm">pts</span><span>Team stats are <b>per 100 possessions</b>, so fast and slow teams compare fairly. Blowout minutes are left out.</span></li>
              <li><span style={{ color: 'var(--muted)' }}><Icon name="info" size={20} /></span><span>Tap <b>ⓘ</b> for how to read ratings, the four factors and the shot chart.</span></li>
            </ul>
          </section>
        )}

        <nav className="weekchips" aria-label="Day">
          {meta.days.map((d) => <a key={d} href={href('nba', 'day', d)} aria-current={d === data.date ? 'page' : undefined}>{d === meta.today ? 'Today' : new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' })}</a>)}
        </nav>
        <div className="small" style={{ marginBottom: 4 }}>{dayLabel(data.date, meta.today)} · {data.games.length} games · stats through {dayLabel(data.through)}</div>

        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 className="section-title">Biggest mismatches</h2>
          <InfoButton topic="nba-ratings" />
        </div>
        <p className="note" style={{ marginTop: -4 }}>Largest gap between an offense's points per 100 possessions and the defense it faces, both adjusted for schedule.</p>
        {data.spotlight.map((s) => byId.get(s.game_id) && <Spotlight key={s.game_id} g={byId.get(s.game_id)!} kind={s.kind} />)}

        {data.featured.length > 0 && (
          <section className="card">
            <div className="card-head"><h2>Efficient scorers vs a weak spot</h2><InfoButton topic="nba-court" /></div>
            <p className="cap">Usage 22%+ and top 40% at their position in true shooting, facing a bottom-third defense in the zone they shoot from most. One per team.</p>
            {data.featured.map((p) => (
              <a key={p.id} className="list-link" href={href('nba', 'player', p.id)}>
                <div className="grow">
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{p.name} <span className="small">{p.pos} · {p.team} vs {p.oppTeam}</span></div>
                  <div className="small" style={{ color: 'var(--text2)' }}>{p.stat}</div>
                  <div className="small" style={{ color: 'var(--text2)' }}>{p.opp}</div>
                </div>
                <span className="chev">›</span>
              </a>
            ))}
          </section>
        )}

        {mine.length > 0 && <h2 className="section-title">Teams you follow</h2>}
        {mine.map((g) => <GameCard key={g.game_id} g={g} />)}

        <h2 className="section-title">Other games</h2>
        <p className="note" style={{ marginTop: -4 }}>Each line: offense rank vs the defense it faces (pts/100, schedule-adjusted). Blue = good for that offense.</p>
        {data.games.filter((g) => !spotIds.has(g.game_id)).map((g) => <GameCard key={g.game_id} g={g} />)}
        <p className="note">Pregame betting lines aren't in the free NBA data feed, so none are shown. No free injury feed either: check availability before relying on a matchup.</p>
      </main>
    </>
  )
}
