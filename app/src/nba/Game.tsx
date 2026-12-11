import { useState } from 'react'
import { RankPair } from '../charts'
import { ZoneBars } from '../court'
import { href, ordinal, useData } from '../lib'
import { ErrorBox, Header, InfoButton, Loading, Rank, Segmented, Takeaway, Toggle } from '../ui'
import { dayLabel, EdgeInterval, tipTime } from './Home'
import type { NbaGame, NbaSide } from './types'

const num = (t: string) => Number(t.replace('−', '-'))
const signed = (v: number) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1)
const restChip = (team: string, r: number | null | undefined) => r == null ? null : { txt: r === 0 ? `${team}: back-to-back` : `${team}: ${r} day${r === 1 ? '' : 's'} rest`, tier: r === 0 ? 'bad' : r >= 2 ? 'good' : '' }

const N = 30

export function NbaPlayerRow({ p }: { p: NbaSide['players'][number] }) {
  return (
    <a className="list-link" href={href('nba', 'player', p.id)}>
      <div className="grow">
        <div className="t1">{p.name} <span className="small">{p.pos}</span></div>
        <div className="t2">{p.stat}</div>
        <div className="t2 muted">{p.opp}</div>
      </div>
      <Rank tier={p.gap >= 2 ? 'good' : p.gap <= -2 ? 'bad' : 'mid'} small><span style={{ display: 'block', lineHeight: 1.1 }}>{signed(p.gap)}<span style={{ display: 'block', fontSize: 9, fontWeight: 500 }}>pts/100</span></span></Rank>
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
        {!data.final && data.date < new Date().toLocaleDateString('en-CA') && <p className="note" style={{ textAlign: 'center', margin: '0 0 6px' }}>This game has been played, but its result isn't in the data yet. The numbers below are from before it.</p>}
        {data.final && <p style={{ textAlign: 'center', fontWeight: 700, margin: '0 0 4px' }}>Final: {data.away} {data.final.away}–{data.final.home} {data.home} <span className="small" style={{ fontWeight: 400 }}>(stats include this game)</span></p>}

        <section className="card">
          <div className="card-head"><h2>Offense vs this defense, pts/100 vs league</h2><InfoButton topic="nba-ratings" /></div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 6 }}>
            {data.sides.map((x) => <EdgeInterval key={x.off} e={x.edge} />)}
          </div>
          <p className="meta" style={{ marginTop: 8 }}>
            {!data.sides.some((x) => x.edge.clear) && <><b>No edge clears normal noise in this game.</b> </>}Band = normal noise · {chips.map((c) => c.txt).join(' · ')} · pace {data.pace.map((p) => `${p.team} ${ordinal(p.rank)}`).join(', ')} fastest
          </p>
        </section>

        <div style={{ position: 'sticky', top: 0, zIndex: 5, background: 'var(--bg)', padding: '6px 0' }}>
          <Segmented label="Which side of the ball" value={side} onChange={setPick} options={[['0', `${data.sides[0].off} offense vs ${data.sides[0].def} D`], ['1', `${data.sides[1].off} offense vs ${data.sides[1].def} D`]]} />
        </div>

        <Takeaway
          text={<><b>{s.off}</b> offense {e.oVal} ({ordinal(e.o)}) · <b>{s.def}</b> defense {num(e.dVal) <= 0 ? 'takes away' : 'gives up'} {Math.abs(num(e.dVal)).toFixed(1)} ({ordinal(e.d)}){num(e.hVal) !== 0 && <> · {num(e.hVal) > 0 ? 'home' : 'road'} {e.hVal}</>} <span className="small">= {signed(e.edge)} pts/100</span></>}
          facts={s.facts.slice(0, 2).map((f) => f.text)}
        >
          {(s.trend || s.sos) && <details className="form"><summary>Form &amp; schedule</summary><p className="meta">{s.trend} {s.sos}</p></details>}
        </Takeaway>

        <section className="card">
          <div className="card-head">
            <h2>Four factors</h2>
            <div className="row" style={{ gap: 2 }}>
              <Toggle label="Schedule-adjusted" on={adj} onChange={setAdj} />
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
