import { EdgeRow, IntervalBar } from '../charts'
import { href, ordinal, useData, useFollow, useLocalFlag } from '../lib'
import { useState } from 'react'
import { ErrorBox, Header, Icon, InfoButton, Loading, Segmented } from '../ui'
import type { NbaDay, NbaDayGame, NbaEdge, NbaMeta } from './types'

/** Today's date on this device, YYYY-MM-DD. */
export const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const signed = (v: number) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1)
const finalTxt = (g: { away: string; home: string; final: { away: number; home: number } | null }) => g.final ? `Final: ${g.away} ${g.final.away}–${g.final.home} ${g.home}` : null

const N = 30
export const tipTime = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }) + ' ET'
export const dayLabel = (d: string, today?: string) => {
  const dt = new Date(d + 'T12:00:00')
  const base = dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
  if (!today) return base
  const diff = Math.round((dt.getTime() - new Date(today + 'T12:00:00').getTime()) / 86400000)
  return diff === 0 ? `Today · ${base}` : diff === 1 ? `Tomorrow · ${base}` : base
}

/** Offense-vs-defense rating vs league for one side, as a dot with a ±2 SE band around zero. */
export function EdgeInterval({ e }: { e: NbaEdge }) {
  const tone = e.clear ? (e.edge > 0 ? 'good' : 'bad') : 'mid'
  return (
    <div className="ivrow">
      <span style={{ fontSize: 13 }}><b>{e.off}</b> <span className="small">O</span></span>
      <IntervalBar v={e.edge} band={e.band} />
      <span className={`big ${tone}`}>{signed(e.edge)}</span>
    </div>
  )
}

function Spotlight({ g, kind }: { g: NbaDayGame; kind: 'mismatch' | 'clash' }) {
  const e = g.edges.reduce((a, b) => (kind === 'clash' ? (a.o + a.d <= b.o + b.d ? a : b) : (a.edge >= b.edge ? a : b)))
  return (
    <a className="card hero game" href={href('nba', 'game', g.game_id)}>
      <div className="teams">
        <span><b style={{ fontSize: 20 }}>{g.away}</b> <span className="small">{g.awayRecord} at</span> <b style={{ fontSize: 20 }}>{g.home}</b> <span className="small">{g.homeRecord}</span></span>
        <span className="chev">›</span>
      </div>
      <p className="take" style={{ fontSize: 15 }}>
        {kind === 'clash'
          ? <>Strength vs strength: <b>{e.off}</b> offense ({ordinal(e.o)}) meets <b>{e.def}</b> defense ({ordinal(e.d)})</>
          : g.edges.some((x) => x.clear)
            ? <><b>{e.off}</b> offense ({ordinal(e.o)}) vs <b>{e.def}</b> defense ({ordinal(e.d)})</>
            : <>No edge clears normal noise. Closest: <b>{e.off}</b> offense ({ordinal(e.o)}) vs <b>{e.def}</b> defense ({ordinal(e.d)})</>}
      </p>
      {g.edges.map((x) => <EdgeInterval key={x.off} e={x} />)}
      <div className="meta">{tipTime(g.start)}{g.b2b.length > 0 ? ` · back-to-back: ${g.b2b.join(', ')}` : ''}</div>
    </a>
  )
}

function GameRow({ g }: { g: NbaDayGame }) {
  return (
    <a className={`gamerow${g.final ? ' final' : ''}`} href={href('nba', 'game', g.game_id)}>
      <div className="top">
        <span><b>{g.away}</b> <span className="small">{g.awayRecord}</span> <span className="small">@</span> <b>{g.home}</b> <span className="small">{g.homeRecord}</span></span>
        <span className="small">{g.final ? finalTxt(g) : tipTime(g.start)}</span>
      </div>
      {g.edges.map((e) => <EdgeRow key={e.off} off={e.off} o={e.o} d={e.d} n={N} />)}
      {(g.b2b.length > 0 || g.out.some((n) => n > 0)) && (
        <div className="meta">
          {g.b2b.length > 0 && `B2B: ${g.b2b.join(', ')}`}{g.b2b.length > 0 && g.out.some((n) => n > 0) ? ' · ' : ''}
          {g.out.some((n) => n > 0) && `missed last game: ${g.away} ${g.out[0]}, ${g.home} ${g.out[1]}`}
        </div>
      )}
    </a>
  )
}

export default function NbaHome({ date }: { date?: string }) {
  const { data: meta, error: me } = useData<NbaMeta>('nba/meta.json')
  const today = localToday()
  const day = date ?? (meta ? (meta.days.find((d) => d >= today) ?? meta.days[meta.days.length - 1] ?? null) : null)
  const { data, error } = useData<NbaDay>(day ? `nba/day/${day}.json` : null)
  const [tips, setTips] = useLocalFlag('sh-nba-tips', true)
  const { follow } = useFollow()
  const [byEdge, setByEdge] = useState(false)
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
              <li><span className="rk good strong sm">4th</span><span><b>Same colors as NFL:</b> blue = good news for the team or player on screen, orange = bad news. Ranks run 1st–30th.</span></li>
              <li><span className="rk mid sm">pts</span><span>Team stats are <b>per 100 possessions</b>, so fast and slow teams compare fairly. Blowout minutes are left out.</span></li>
              <li><span style={{ color: 'var(--muted)' }}><Icon name="info" size={20} /></span><span>Tap <b>ⓘ</b> for how to read ratings, the four factors and the shot chart.</span></li>
            </ul>
          </section>
        )}

        <nav className="weekchips" aria-label="Day">
          {meta.days.map((d) => <a key={d} href={href('nba', 'day', d)} aria-current={d === data.date ? 'page' : undefined}>{d === today ? 'Today' : new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' })}</a>)}
        </nav>
        <div className="row" style={{ justifyContent: 'space-between', marginTop: -6 }}>
          <h2 className="section-title" style={{ marginTop: 0 }}>Best edges · {dayLabel(data.date, today)}</h2>
          <InfoButton topic="nba-ratings" />
        </div>
        <p className="note" style={{ marginTop: -6 }}>Offense vs defense, pts/100 vs league · band = normal noise · grey = inside it</p>
        {data.spotlight.length === 0 && <p className="note">All of this day's games are final.</p>}
        {data.spotlight.map((s) => byId.get(s.game_id) && <Spotlight key={s.game_id} g={byId.get(s.game_id)!} kind={s.kind} />)}

        {data.featured.length > 0 && (
          <section className="card">
            <div className="card-head"><h2>Efficient scorers, soft zones</h2><InfoButton topic="nba-court" /></div>
            <p className="cap">Chip = extra pts per 100 of his shots vs a league-average D</p>
            {data.featured.map((p) => (
              <a key={p.id} className="list-link" href={href('nba', 'player', p.id)}>
                <div className="grow">
                  <div className="t1">{p.name} <span className="small">{p.pos} · {p.team} vs {p.oppTeam}</span></div>
                  <div className="t2">{p.stat}</div>
                  <div className="t2 muted">{p.opp}</div>
                </div>
                <span className="rk sm good" title={p.gapTxt} style={{ textAlign: 'center', lineHeight: 1.1 }}>{signed(p.gap)}<span style={{ display: 'block', fontSize: 9, fontWeight: 500 }}>pts/100</span></span>
              </a>
            ))}
          </section>
        )}

        {mine.length > 0 && <h2 className="section-title">Teams you follow</h2>}
        {mine.length > 0 && <section className="card">{mine.map((g) => <GameRow key={g.game_id} g={g} />)}</section>}

        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 className="section-title">All games</h2>
          <Segmented label="Sort games" value={byEdge ? 'e' : 'k'} onChange={(v) => setByEdge(v === 'e')} options={[['k', 'Tip-off'], ['e', 'Biggest edge']]} />
        </div>
        <section className="card">
          <p className="cap" style={{ marginTop: 0, marginBottom: 6 }}>Each bar: offense rank v defense rank · leans blue = edge to that offense · grey = within 5 ranks</p>
          {data.games.filter((g) => !spotIds.has(g.game_id)).sort((a, b) => (byEdge ? Math.max(...b.edges.map((e) => e.edge)) - Math.max(...a.edges.map((e) => e.edge)) : 0)).map((g) => <GameRow key={g.game_id} g={g} />)}
        </section>
        <p className="note">No pregame lines or injury feed in the free data · see ⓘ</p>
      </main>
    </>
  )
}
