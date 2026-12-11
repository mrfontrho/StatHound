import { useState } from 'react'
import { RankPair } from '../charts'
import { ZoneBars } from '../court'
import { href, ordinal, useData } from '../lib'
import { ErrorBox, Header, InfoButton, Loading, Rank, Segmented } from '../ui'
import { dayLabel, tipTime } from './Home'
import type { NbaGame, NbaSide } from './types'

const signed = (v: number) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1)
const restChip = (team: string, r: number | null | undefined) => r == null ? null : { txt: r === 0 ? `${team}: back-to-back` : `${team}: ${r} day${r === 1 ? '' : 's'} rest`, tier: r === 0 ? 'bad' : r >= 2 ? 'good' : '' }

const N = 30

export function NbaPlayerRow({ p }: { p: NbaSide['players'][number] }) {
  return (
    <a className="list-link" href={href('nba', 'player', p.id)}>
      <div className="grow">
        <div style={{ fontWeight: 600, fontSize: 14 }}>{p.name} <span className="small">{p.pos} · {p.team}</span></div>
        <div className="small" style={{ color: 'var(--text2)' }}>{p.stat}</div>
        <div className="small" style={{ color: 'var(--text2)' }}>{p.opp}</div>
        <div className="small" style={{ color: 'var(--text2)' }}>Shot-mix gap: {p.gapTxt}</div>
      </div>
      <Rank tier={p.gap >= 2 ? 'good' : p.gap <= -2 ? 'bad' : 'mid'} small>{signed(p.gap)}</Rank>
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
  const chips = [restChip(data.away, data.restDays[0]), restChip(data.home, data.restDays[1])].filter(Boolean) as { txt: string; tier: string }[]
  const e = s.edge
  return (
    <>
      <Header title={<>{data.away} <span className="small">at</span> {data.home}</>} sub={`${dayLabel(data.date)} · ${tipTime(data.start)}`} />
      <main>
        <div className="row" style={{ justifyContent: 'space-around', margin: '4px 0 12px' }}>
          <a href={href('nba', 'team', data.away)} style={{ textAlign: 'center' }}><div style={{ fontSize: 22, fontWeight: 800 }}>{data.away}</div><div className="small">{data.awayName} · {data.awayRecord}</div></a>
          <span className="small">at</span>
          <a href={href('nba', 'team', data.home)} style={{ textAlign: 'center' }}><div style={{ fontSize: 22, fontWeight: 800 }}>{data.home}</div><div className="small">{data.homeName} · {data.homeRecord}</div></a>
        </div>
        {data.final && <p style={{ textAlign: 'center', fontWeight: 700, margin: '0 0 8px' }}>Final: {data.away} {data.final.away}–{data.final.home} {data.home} <span className="small" style={{ fontWeight: 400 }}>(stats below include this game)</span></p>}
        <div className="chips">
          {chips.map((c) => <span key={c.txt} className={'chip ' + c.tier}>{c.txt}</span>)}
          {data.sides.map((x) => x.out.length > 0 && <span key={x.off} className="chip bad">{x.off}: {x.out.length} regular{x.out.length > 1 ? 's' : ''} missed last game</span>)}
        </div>
        <div style={{ position: 'sticky', top: 0, zIndex: 5, background: 'var(--bg)', padding: '6px 0' }}>
          <Segmented label="Which side of the ball" value={side} onChange={setPick} options={[['0', `${data.sides[0].off} offense vs ${data.sides[0].def} D`], ['1', `${data.sides[1].off} offense vs ${data.sides[1].def} D`]]} />
        </div>
        <p className="note" style={{ marginTop: 0 }}>Colors here are from <b>{s.off}'s offense</b>'s point of view: blue = good for {s.off}.</p>

        <section className="card">
          <div className="card-head"><h2>Expected offense</h2><InfoButton topic="nba-ratings" /></div>
          <div className="row" style={{ gap: 10, marginTop: 4 }}>
            <span className={'rk ' + (e.edge > 0 ? 'good' : e.edge < 0 ? 'bad' : 'mid')} style={{ fontSize: 18 }}>{signed(e.edge)}</span>
            <span className="grow" style={{ fontSize: 13 }}>pts/100 vs league for {s.off}, ± {e.band.toFixed(1)}{e.clear ? '' : ' · within normal noise'}</span>
          </div>
          <p className="cap" style={{ marginTop: 6 }}>{s.off} offense {e.oVal} ({ordinal(e.o)}) + {s.def} defense {e.dVal} allowed ({ordinal(e.d)}) + home court {e.hVal}. Schedule-adjusted.</p>
        </section>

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
          {s.rows.slice(0, 2).map((r) => <RankPair key={r.id} row={r} adj={adj} n={N} />)}
          <details className="more">
            <summary>Turnovers, rebounding, free throws</summary>
            {s.rows.slice(2).map((r) => <RankPair key={r.id} row={r} adj={adj} n={N} />)}
          </details>
        </section>

        <section className="card">
          <div className="card-head"><h2>Where {s.off} shoots vs {s.def}'s defense</h2><InfoButton topic="nba-court" /></div>
          <p className="cap">Bars: share of {s.off}'s shots from each zone. Number and color: points per shot {s.def} allows there (heavily shrunk toward league, since zone defense is noisy). <b>Blue = soft for {s.def}</b>, good for {s.off}.</p>
          <ZoneBars zones={s.zones} goodWhen="high" who={s.off} shareLabel={`${s.off} shot share`} ppsLabel={`${s.def} allows`} showRank nTeams={N} rankLabel={`${s.def} defense`} />
          <p className="note">Shot quality: {s.off}'s shot mix is worth {s.shotQ.o.toFixed(3)} pts/shot at league rates ({ordinal(s.shotQ.oRank)}); {s.def} allows a mix worth {s.shotQ.d.toFixed(3)} ({ordinal(s.shotQ.dRank)} best).</p>
        </section>

        {s.players.length > 0 && (
          <section className="card">
            <h2>{s.off}: biggest offensive load</h2>
            <p className="cap">Top three by usage × minutes among players who played last game. Chip = how {s.def}'s zone defense lines up with each player's shot mix, in points per 100 of his shots vs a league-average defense.</p>
            {s.players.map((p) => <NbaPlayerRow key={p.id} p={p} />)}
          </section>
        )}

        {s.out.length > 0 && (
          <section className="card">
            <h2>{s.off}: recently out</h2>
            <p className="cap">Regulars (15+ min/game) missing from {s.off}'s most recent box scores. Not an injury report.</p>
            {s.out.map((p) => (
              <a key={p.id} className="list-link" href={href('nba', 'player', p.id)}>
                <div className="grow"><div style={{ fontWeight: 600, fontSize: 14 }}>{p.name}</div><div className="small">{p.txt}</div></div>
                <span className="chev">›</span>
              </a>
            ))}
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
        <p className="note">Stats through {dayLabel(data.through)}. Team stats leave out garbage time (late, lopsided 4th quarters). Player stats use all minutes.</p>
      </main>
    </>
  )
}
