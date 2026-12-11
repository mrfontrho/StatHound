import { EdgeRow } from '../charts'
import { useState } from 'react'
import { href, kickoff, ordinal, useData, useFollow, useLocalFlag } from '../lib'
import type { Meta, Week as WeekT, WeekGame } from '../types'
import { ErrorBox, Header, Icon, InfoButton, Loading, Rank, Segmented } from '../ui'

function Spotlight({ g, kind }: { g: WeekGame; kind: 'mismatch' | 'clash' }) {
  // mismatch: the side with the largest edge; clash: the side where offense and defense are both strong
  const e = g.edges.reduce((a, b) => (kind === 'clash' ? (a.o + a.d <= b.o + b.d ? a : b) : (a.edge >= b.edge ? a : b)))
  return (
    <a className="card hero game" href={href('matchup', g.game_id)}>
      <div className="teams">
        <span><b style={{ fontSize: 20 }}>{g.away}</b> <span className="small">{g.awayRecord} at</span> <b style={{ fontSize: 20 }}>{g.home}</b> <span className="small">{g.homeRecord}</span></span>
        <span className="chev">›</span>
      </div>
      <p className="take" style={{ fontSize: 15 }}>
        {kind === 'clash'
          ? <>Strength vs strength: <b>{e.off}</b> offense ({ordinal(e.o)}) meets <b>{e.def}</b> defense ({ordinal(e.d)})</>
          : <><b>{e.off}</b> offense <b className={e.o <= 10 ? 'good' : e.o >= 23 ? 'bad' : ''}>{ordinal(e.o)}</b> vs <b>{e.def}</b> defense <b className={e.d >= 23 ? 'good' : e.d <= 10 ? 'bad' : ''}>{ordinal(e.d)}</b></>}
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>{g.edges.map((x) => <EdgeRow key={x.off} off={x.off} o={x.o} d={x.d} />)}</div>
      <div className="meta">{kickoff(g.gameday, g.gametime, g.weekday)}{g.line ? ` · ${g.line}` : ''}</div>
    </a>
  )
}

function GameRow({ g }: { g: WeekGame }) {
  return (
    <a className={`gamerow${g.final ? ' final' : ''}`} href={href('matchup', g.game_id)}>
      <div className="top">
        <span><b>{g.away}</b> <span className="small">{g.awayRecord}</span> <span className="small">@</span> <b>{g.home}</b> <span className="small">{g.homeRecord}</span></span>
        <span className="small">{g.final ? `Final · ${g.final}` : kickoff(g.gameday, g.gametime, g.weekday).split(' · ')[0]}</span>
      </div>
      {g.edges.map((e) => <EdgeRow key={e.off} off={e.off} o={e.o} d={e.d} />)}
      {g.line && <div className="meta">{g.line}</div>}
    </a>
  )
}

export default function WeekPage({ week }: { week?: number }) {
  const { data: meta, error: me } = useData<Meta>('meta.json')
  const wk = week ?? meta?.upcomingWeek ?? null
  const { data, error } = useData<WeekT>(wk ? `week/${wk}.json` : null)
  const [tips, setTips] = useLocalFlag('sh-tips', true)
  const { follow } = useFollow()
  const [moreFeat, setMoreFeat] = useState(false)
  const [byEdge, setByEdge] = useState(false)
  if (me || error) return <><Header back={false} /><main><ErrorBox msg={me || error || ''} /></main></>
  if (!meta || !data) return <><Header back={false} /><main><Loading /></main></>
  const byId = new Map(data.games.map((g) => [g.game_id, g]))
  const spot = (data.spotlight ?? [{ game_id: data.pinned, kind: 'mismatch' as const }]).filter((s) => byId.has(s.game_id))
  const spotIds = new Set(spot.map((s) => s.game_id))
  const followedTeams = data.games.filter((g) => follow.teams.includes(g.away) || follow.teams.includes(g.home))
  const edgeOf = (g: WeekGame) => Math.max(...g.edges.map((e) => e.d - e.o))
  const rest = data.games.filter((g) => !spotIds.has(g.game_id)).sort((a, b) => (byEdge ? edgeOf(b) - edgeOf(a) : 0))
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
              <li><span className="rk good strong sm">4th</span><span><b>Blue = good news for the team or player you're looking at; orange = bad news.</b> Grey is middle-of-pack or a usage stat.</span></li>
              <li><span className="rk mid sm">1st</span><span><b>Ranks run 1st–32nd per unit, 1st = best.</b> A defense ranked 32nd is the worst defense, so it shows <b>blue</b> next to the offense facing it.</span></li>
              <li><span className="rk role sm">95</span><span>Players get <b>percentiles</b> vs their position (95 = better than 95%).</span></li>
              <li><span style={{ color: 'var(--muted)' }}><Icon name="info" size={20} /></span><span>Tap <b>ⓘ</b> on any card for a quick "how to read".</span></li>
            </ul>
          </section>
        )}

        <nav className="weekchips" aria-label="Week">
          {meta.weeks.map((w) => <a key={w} href={href('week', w)} aria-current={w === data.week ? 'page' : undefined}>Wk {w}</a>)}
        </nav>
        <div className="row" style={{ justifyContent: 'space-between', marginTop: -6 }}>
          <h2 className="section-title" style={{ marginTop: 0 }}>Biggest mismatches · Week {data.week}</h2>
          <InfoButton topic="matchup" />
        </div>
        {spot.map((s) => <Spotlight key={s.game_id} g={byId.get(s.game_id)!} kind={s.kind} />)}

        {data.featured.length > 0 && (
          <section className="card">
            <div className="card-head"><h2>Efficient players vs a weak spot</h2><InfoButton topic="percentile" /></div>
            <p className="cap">Chip = opponent's rank defending that position · blue = soft</p>
            <div style={{ marginTop: 4 }}>
              {(moreFeat ? data.featured : data.featured.slice(0, 3)).map((p) => (
                <a key={p.id} className="list-link" href={href('player', p.id)}>
                  <div className="grow">
                    <div className="t1">{p.name} <span className="small">{p.pos} · {p.team} vs {p.oppTeam}</span></div>
                    <div className="t2">{p.stat}</div>
                    <div className="t2 muted">{p.opp}</div>
                  </div>
                  <Rank r={p.oppRank} tier={p.oppTier} small />
                </a>
              ))}
            </div>
            {data.featured.length > 3 && <button className="btn ghost" style={{ marginTop: 6 }} onClick={() => setMoreFeat(!moreFeat)} aria-expanded={moreFeat}>{moreFeat ? 'Show fewer' : `Show ${data.featured.length - 3} more`}</button>}
          </section>
        )}

        {followedTeams.length > 0 && <h2 className="section-title">Teams you follow</h2>}
        {followedTeams.length > 0 && <section className="card">{followedTeams.map((g) => <GameRow key={g.game_id} g={g} />)}</section>}

        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 className="section-title">All games</h2>
          <Segmented label="Sort games" value={byEdge ? 'e' : 'k'} onChange={(v) => setByEdge(v === 'e')} options={[['k', 'Kickoff'], ['e', 'Biggest edge']]} />
        </div>
        <section className="card">
          <p className="cap" style={{ marginTop: 0, marginBottom: 6 }}>Each bar: offense rank v defense rank · leans blue = edge to that offense · grey = within 5 ranks</p>
          {rest.map((g) => <GameRow key={g.game_id} g={g} />)}
        </section>
      </main>
    </>
  )
}
