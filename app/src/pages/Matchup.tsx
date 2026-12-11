import { useState } from 'react'
import { GapStrip, RankPair, ZoneGrid } from '../charts'
import { href, kickoff, ordinal, useData } from '../lib'
import type { Matchup, WatchPlayer } from '../types'
import { ErrorBox, Header, InfoButton, Loading, Rank, Segmented } from '../ui'

export function PlayerRow({ p }: { p: WatchPlayer }) {
  return (
    <a className="list-link" href={href('player', p.id)}>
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

export default function MatchupPage({ id }: { id: string }) {
  const { data, error } = useData<Matchup>(`matchup/${id}.json`)
  const [sidePick, setSide] = useState<'0' | '1' | null>(null)
  const [adj, setAdj] = useState(false)
  const [zoneView, setZoneView] = useState<'pass' | 'run'>('pass')
  if (error) return <><Header title="Matchup" /><main><ErrorBox msg={error} /></main></>
  if (!data) return <><Header title="Matchup" /><main><Loading /></main></>
  const side = sidePick ?? ((data.sides[1].mismatch ?? 0) > (data.sides[0].mismatch ?? 0) ? '1' : '0')
  const s = data.sides[Number(side)]
  return (
    <>
      <Header
        title={<>{data.away} <span className="small">at</span> {data.home}</>}
        sub={`${kickoff(data.gameday, data.gametime, data.weekday)}${data.line ? ' · ' + data.line : ''}`}
      />
      <main>
        <div className="row" style={{ justifyContent: 'space-around', margin: '4px 0 12px' }}>
          <a href={href('team', data.away)} style={{ textAlign: 'center' }}><div style={{ fontSize: 22, fontWeight: 800 }}>{data.away}</div><div className="small">{data.awayName} · {data.awayRecord}</div></a>
          <span className="small">at</span>
          <a href={href('team', data.home)} style={{ textAlign: 'center' }}><div style={{ fontSize: 22, fontWeight: 800 }}>{data.home}</div><div className="small">{data.homeName} · {data.homeRecord}</div></a>
        </div>

        <Segmented label="Which side of the ball" value={side} onChange={setSide} options={[['0', `${data.sides[0].off} offense vs ${data.sides[0].def} D`], ['1', `${data.sides[1].off} offense vs ${data.sides[1].def} D`]]} />

        <section className="card">
          <div className="card-head">
            <h2>Strength vs strength</h2>
            <InfoButton topic="matchup" />
          </div>
          <p className="cap">Each row: where {s.off}'s offense ranks, and where {s.def}'s defense ranks against it. 1st = best. A long blue bar means the offense holds the edge on paper.</p>
          <div className="toggle-row">
            <span id="adj-l">Adjust for schedule strength</span>
            <button className="switch" role="switch" aria-checked={adj} aria-labelledby="adj-l" onClick={() => setAdj(!adj)}><span /></button>
          </div>
          {s.rows.map((r) => <RankPair key={r.id} row={r} adj={adj} />)}
          {adj && <p className="note">Schedule-adjusted ranks are shown only for EPA and success-rate rows; others stay raw.</p>}
        </section>

        {s.facts.length > 0 && (
          <section className="card">
            <h2>What stands out</h2>
            <ul className="explain" style={{ marginTop: 6 }}>
              {s.facts.map((f, i) => <li key={i}><span className="dot" /><span>{f.text}</span></li>)}
            </ul>
          </section>
        )}

        <section className="card">
          <div className="card-head">
            <h2>Where {s.off} attacks</h2>
            <InfoButton topic="zones" />
          </div>
          <Segmented label="Pass or run" value={zoneView} onChange={setZoneView} options={[['pass', 'Pass zones'], ['run', 'Run gaps']]} />
          <p className="cap" style={{ marginTop: 8 }}>
            Each cell is {s.def}'s defensive rank in that area (orange = gives up a lot there). The % is how often {s.off} throws or runs there. Tap a cell for details.
          </p>
          {zoneView === 'pass' ? <ZoneGrid zones={s.zones} shareOf={s.off} /> : <GapStrip gaps={s.gaps} shareOf={s.off} />}
        </section>

        {s.players.length > 0 && (
          <section className="card">
            <h2>{s.off} players to watch</h2>
            <p className="cap">Highest usage at each position, with how {s.def} defends that position.</p>
            {s.players.map((p) => <PlayerRow key={p.id} p={p} />)}
          </section>
        )}

        <section className="card">
          <div className="card-head"><h2>Context</h2><InfoButton topic="trend" /></div>
          <ul className="explain" style={{ marginTop: 6 }}>
            <li><span className="dot" /><span>{s.trend}</span></li>
            <li><span className="dot" /><span>{s.sos}</span></li>
            {data.line && <li><span className="dot" /><span>Market line: {data.line}</span></li>}
          </ul>
        </section>

        <section className="card">
          <h2>Injury report</h2>
          {[data.away, data.home].map((t) => {
            const list = data.injuries[t] || []
            return (
              <div key={t} style={{ marginTop: 8 }}>
                <div style={{ fontWeight: 600, fontSize: 13 }}>{t}</div>
                {list.length === 0
                  ? <div className="small">No players listed yet. Reports usually post Wednesday–Friday.</div>
                  : list.map((i) => <div key={i.name} className="small" style={{ color: 'var(--text2)' }}>{i.name} ({i.pos}) · <b>{i.status}</b>{i.injury ? ` · ${i.injury}` : ''}</div>)}
              </div>
            )
          })}
        </section>
        <p className="note">Ranks through Week {data.throughWeek}. Garbage time (win probability under 10% or over 90%) is excluded.</p>
      </main>
    </>
  )
}
