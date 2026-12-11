import { useState } from 'react'
import { RankPair } from '../charts'
import { Court } from '../court'
import { href, ordinal, useData } from '../lib'
import { ErrorBox, Header, InfoButton, Loading, Rank, Segmented } from '../ui'
import { dayLabel, tipTime } from './Home'
import type { NbaGame, NbaSide } from './types'

const N = 30

export function NbaPlayerRow({ p }: { p: NbaSide['players'][number] }) {
  return (
    <a className="list-link" href={href('nba', 'player', p.id)}>
      <div className="grow">
        <div style={{ fontWeight: 600, fontSize: 14 }}>{p.name} <span className="small">{p.pos} · {p.team}</span></div>
        <div className="small" style={{ color: 'var(--text2)' }}>{p.stat}</div>
        <div className="small" style={{ color: 'var(--text2)' }}>{p.opp}</div>
      </div>
      <Rank tier={p.oppTier} small>{`Opp ${ordinal(p.oppRank)}`}</Rank>
      <span className="chev">›</span>
    </a>
  )
}

export default function NbaGamePage({ id }: { id: string }) {
  const { data, error } = useData<NbaGame>(`nba/game/${id}.json`)
  const [pick, setPick] = useState<'0' | '1' | null>(null)
  const [adj, setAdj] = useState(true)
  if (error) return <><Header title="Game" /><main><ErrorBox msg={error} /></main></>
  if (!data) return <><Header title="Game" /><main><Loading /></main></>
  const side = pick ?? (data.sides[1].mismatch > data.sides[0].mismatch ? '1' : '0')
  const s = data.sides[Number(side)]
  return (
    <>
      <Header title={<>{data.away} <span className="small">at</span> {data.home}</>} sub={`${dayLabel(data.date)} · ${tipTime(data.start)}`} />
      <main>
        <div className="row" style={{ justifyContent: 'space-around', margin: '4px 0 12px' }}>
          <a href={href('nba', 'team', data.away)} style={{ textAlign: 'center' }}><div style={{ fontSize: 22, fontWeight: 800 }}>{data.away}</div><div className="small">{data.awayName} · {data.awayRecord}</div></a>
          <span className="small">at</span>
          <a href={href('nba', 'team', data.home)} style={{ textAlign: 'center' }}><div style={{ fontSize: 22, fontWeight: 800 }}>{data.home}</div><div className="small">{data.homeName} · {data.homeRecord}</div></a>
        </div>
        <div style={{ position: 'sticky', top: 0, zIndex: 5, background: 'var(--bg)', padding: '6px 0' }}>
          <Segmented label="Which side of the ball" value={side} onChange={setPick} options={[['0', `${data.sides[0].off} offense vs ${data.sides[0].def} D`], ['1', `${data.sides[1].off} offense vs ${data.sides[1].def} D`]]} />
        </div>
        <p className="note" style={{ marginTop: 0 }}>Colors here are from <b>{s.off}'s offense</b>'s point of view: blue = good for {s.off}.</p>

        <section className="card">
          <h2>What stands out</h2>
          <ul className="explain" style={{ marginTop: 6 }}>
            {s.facts.map((f, i) => <li key={i}><span className="dot" /><span>{f.text}</span></li>)}
          </ul>
        </section>

        <section className="card">
          <div className="card-head"><h2>Four factors, head to head</h2><InfoButton topic="nba-factors" /></div>
          <p className="cap">Left: {s.off}'s offense rank and value. Right: {s.def}'s defense rank and value allowed. 1st = best of {N}. Bar leans toward the side with the edge.</p>
          <div className="toggle-row">
            <span id="adj-l">Adjust rating for schedule strength</span>
            <button className="switch" role="switch" aria-checked={adj} aria-labelledby="adj-l" onClick={() => setAdj(!adj)}><span /></button>
          </div>
          {s.rows.map((r) => <RankPair key={r.id} row={r} adj={adj} n={N} />)}
        </section>

        <section className="card">
          <div className="card-head"><h2>Where {s.off} shoots vs {s.def}'s defense</h2><InfoButton topic="nba-court" /></div>
          <p className="cap">Big number = share of {s.off}'s shots from each zone. Small number and color = FG% {s.def} allows there, ranked of {N}. <b>Blue = a soft spot</b> for {s.def}.</p>
          <Court zones={s.zones} mode="rank" invert shareLabel={`${s.off} shot share`} fgLabel={`${s.def} allows`} />
        </section>

        {s.players.length > 0 && (
          <section className="card">
            <h2>{s.off} players to watch</h2>
            <p className="cap">Biggest offensive load (usage × minutes), with how {s.def} defends the zone each shoots from most. Chip = {s.def}'s rank there (blue = soft).</p>
            {s.players.map((p) => <NbaPlayerRow key={p.id} p={p} />)}
          </section>
        )}

        <section className="card">
          <div className="card-head"><h2>Context</h2><InfoButton topic="nba-rest" /></div>
          <ul className="explain" style={{ marginTop: 6 }}>
            {data.rest.map((r) => <li key={r}><span className="dot" /><span>{r}</span></li>)}
            <li><span className="dot" /><span>Pace: {data.pace.map((p) => `${p.team} ${p.v.toFixed(1)} possessions/48 (${ordinal(p.rank)} fastest)`).join(' · ')}</span></li>
            <li><span className="dot" /><span>{s.trend}</span></li>
            <li><span className="dot" /><span>{s.sos}</span></li>
          </ul>
          <p className="note">No injury report or pregame line in the free data. Check who's playing before reading too much into player matchups.</p>
        </section>
        <p className="note">Stats through {dayLabel(data.through)}. Team stats leave out garbage time (4th quarter, margin 20+).</p>
      </main>
    </>
  )
}
