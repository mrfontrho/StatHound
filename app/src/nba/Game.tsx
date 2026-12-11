import { useState } from 'react'
import { RankPair } from '../charts'
import { ZoneBars } from '../court'
import { href, ordinal, useData } from '../lib'
import { ErrorBox, Header, InfoButton, Loading, Rank, Segmented, Takeaway } from '../ui'
import { dayLabel, EdgeInterval, tipTime } from './Home'
import type { NbaGame, NbaSide } from './types'

const signed = (v: number) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1)
const restChip = (team: string, r: number | null | undefined) => r == null ? null : { txt: r === 0 ? `${team}: back-to-back` : `${team}: ${r} day${r === 1 ? '' : 's'} rest`, tier: r === 0 ? 'bad' : r >= 2 ? 'good' : '' }

const N = 30

export function NbaPlayerRow({ p }: { p: NbaSide['players'][number] }) {
  return (
    <a className="list-link" href={href('nba', 'player', p.id)}>
      <div className="grow">
        <div className="t1">{p.name} <span className="small">{p.pos}</span></div>
        <div className="t2">{p.stat}</div>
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
        {data.final && <p style={{ textAlign: 'center', fontWeight: 700, margin: '0 0 4px' }}>Final: {data.away} {data.final.away}–{data.final.home} {data.home} <span className="small" style={{ fontWeight: 400 }}>(stats include this game)</span></p>}

        <section className="card hero">
          <div className="card-head"><h2>Expected offense, pts/100 vs league</h2><InfoButton topic="nba-ratings" /></div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 6 }}>
            {data.sides.map((x) => <EdgeInterval key={x.off} e={x.edge} />)}
          </div>
          <p className="meta" style={{ marginTop: 8 }}>
            Band = normal noise · {chips.map((c) => c.txt).join(' · ')} · pace {data.pace.map((p) => `${p.team} ${ordinal(p.rank)}`).join(', ')} fastest
          </p>
        </section>

        <div style={{ position: 'sticky', top: 0, zIndex: 5, background: 'var(--bg)', padding: '6px 0' }}>
          <Segmented label="Which side of the ball" value={side} onChange={setPick} options={[['0', `${data.sides[0].off} offense vs ${data.sides[0].def} D`], ['1', `${data.sides[1].off} offense vs ${data.sides[1].def} D`]]} />
        </div>

        <Takeaway
          text={<><b>{s.off}</b> offense {e.oVal} ({ordinal(e.o)}) + <b>{s.def}</b> defense {e.dVal} ({ordinal(e.d)}) + home {e.hVal}</>}
          facts={s.facts.map((f) => f.text)}
        >
          <p className="meta" style={{ marginTop: 8 }}>{s.trend} {s.sos}</p>
        </Takeaway>

        <section className="card">
          <div className="card-head">
            <h2>Four factors</h2>
            <div className="row" style={{ gap: 2 }}>
              <button className="rk sm" aria-pressed={adj} onClick={() => setAdj(!adj)} style={{ border: '1px solid var(--line2)', background: adj ? 'var(--text)' : 'transparent', color: adj ? 'var(--bg)' : 'var(--text2)', padding: '4px 10px', borderRadius: 14 }}>{adj ? 'Schedule-adj.' : 'Raw ranks'}</button>
              <InfoButton topic="nba-factors" />
            </div>
          </div>
          <p className="cap" style={{ marginBottom: 6 }}>{s.off} O rank v {s.def} D rank · bar leans to the edge</p>
          {s.rows.map((r) => <RankPair key={r.id} row={r} adj={adj} n={N} />)}
        </section>

        <section className="card">
          <div className="card-head"><h2>Where {s.off} shoots</h2><InfoButton topic="nba-court" /></div>
          <p className="cap">Length = {s.off} shot share · color = pts/shot {s.def} allows</p>
          <p className="meta" style={{ marginTop: 2 }}>Shot-mix value: {s.off} {s.shotQ.o.toFixed(3)} ({ordinal(s.shotQ.oRank)}) · {s.def} allows {s.shotQ.d.toFixed(3)} ({ordinal(s.shotQ.dRank)} best)</p>
          <ZoneBars zones={s.zones} goodWhen="high" who={s.off} shareLabel={`${s.off} shot share`} ppsLabel={`${s.def} allows`} showRank nTeams={N} rankLabel={`${s.def} defense`} />
        </section>

        {s.players.length > 0 && (
          <section className="card">
            <h2>{s.off}: biggest offensive load</h2>
            <p className="cap">Chip = shot-mix gap vs {s.def}, pts per 100 of his shots</p>
            {s.players.map((p) => <NbaPlayerRow key={p.id} p={p} />)}
          </section>
        )}

        {s.out.length > 0 && (
          <section className="card">
            <h2>{s.off}: recently out</h2>
            <p className="cap">Regulars missing from the latest box scores · not an injury report</p>
            {s.out.map((p) => (
              <a key={p.id} className="list-link" href={href('nba', 'player', p.id)}>
                <div className="grow"><div className="t1">{p.name}</div><div className="t2">{p.txt}</div></div>
              </a>
            ))}
          </section>
        )}
        <p className="note">Stats through {dayLabel(data.through)} · no injury feed or lines · see ⓘ</p>
      </main>
    </>
  )
}
