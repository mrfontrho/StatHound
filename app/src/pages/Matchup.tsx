import { useState } from 'react'
import { GapStrip, RankPair, ZoneGrid } from '../charts'
import { href, kickoff, ordinal, useData } from '../lib'
import type { Matchup, WatchPlayer } from '../types'
import { ErrorBox, Header, InfoButton, Loading, Rank, Segmented, Takeaway } from '../ui'

export function PlayerRow({ p }: { p: WatchPlayer }) {
  return (
    <a className="list-link" href={href('player', p.id)}>
      <div className="grow">
        <div className="t1">{p.name} <span className="small">{p.pos}</span></div>
        <div className="t2">{p.stat}</div>
      </div>
      <Rank r={p.oppRank} tier={p.oppTier} small />
    </a>
  )
}

export default function MatchupPage({ id }: { id: string }) {
  const { data, error } = useData<Matchup>(`matchup/${id}.json`)
  const [sidePick, setSide] = useState<'0' | '1' | null>(null)
  const [adjPick, setAdj] = useState<boolean | null>(null)
  const [allRows, setAllRows] = useState(false)
  const [zoneView, setZoneView] = useState<'pass' | 'run'>('pass')
  if (error) return <><Header title="Matchup" /><main><ErrorBox msg={error} /></main></>
  if (!data) return <><Header title="Matchup" /><main><Loading /></main></>
  const side = sidePick ?? ((data.sides[1].mismatch ?? 0) > (data.sides[0].mismatch ?? 0) ? '1' : '0')
  const s = data.sides[Number(side)]
  const adj = adjPick ?? data.throughWeek >= 6 // adjusted is the more honest default once schedules diverge
  const r0 = s.rows[0]
  const o0 = adj && r0.oAdj != null ? r0.oAdj : r0.o, d0 = adj && r0.dAdj != null ? r0.dAdj : r0.d
  const lean = d0 - o0 >= 6 ? 'good' : o0 - d0 >= 6 ? 'bad' : ''
  const tierOf = (r: number, opp = false) => { const x = opp ? 33 - r : r; return x <= 10 ? 'good' : x >= 23 ? 'bad' : '' }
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

        <div style={{ position: 'sticky', top: 0, zIndex: 5, background: 'var(--bg)', padding: '6px 0' }}>
          <Segmented label="Which side of the ball" value={side} onChange={setSide} options={[['0', `${data.sides[0].off} offense vs ${data.sides[0].def} D`], ['1', `${data.sides[1].off} offense vs ${data.sides[1].def} D`]]} />
        </div>

        <Takeaway
          tone={lean}
          info="matchup"
          text={<><b>{s.off}</b>'s offense (<b className={tierOf(o0)}>{ordinal(o0)}</b>) meets <b>{s.def}</b>'s defense (<b className={tierOf(d0, true)}>{ordinal(d0)}</b>) in EPA per play.</>}
          kpis={[
            { k: `${s.off} offense`, v: r0.oVal, m: `${ordinal(o0)} of 32`, tone: tierOf(o0) },
            { k: `${s.def} defense`, v: r0.dVal, m: `${ordinal(d0)} of 32`, tone: tierOf(d0, true) },
            ...(data.line ? [{ k: 'Line', v: <span style={{ fontSize: 15 }}>{data.line}</span> }] : []),
          ]}
          facts={s.facts.map((f) => f.text)}
        >
          <p className="meta" style={{ marginTop: 10 }}>{s.trend} {s.sos}</p>
        </Takeaway>

        <section className="card">
          <div className="card-head">
            <h2>Head to head</h2>
            <div className="row" style={{ gap: 2 }}>
              <button className="rk sm" aria-pressed={adj} onClick={() => setAdj(!adj)} style={{ border: '1px solid var(--line2)', background: adj ? 'var(--text)' : 'transparent', color: adj ? 'var(--bg)' : 'var(--text2)', padding: '4px 10px', borderRadius: 14 }}>{adj ? 'Schedule-adj.' : 'Raw ranks'}</button>
              <InfoButton topic="matchup" />
            </div>
          </div>
          <p className="cap" style={{ marginBottom: 6 }}>{s.off} O rank v {s.def} D rank · bar leans to the side with the edge</p>
          {(allRows ? s.rows : s.rows.slice(0, 5)).map((r) => <RankPair key={r.id} row={r} adj={adj} />)}
          {s.rows.length > 5 && <button className="btn ghost" style={{ marginTop: 8, width: '100%' }} onClick={() => setAllRows(!allRows)} aria-expanded={allRows}>
            {allRows ? 'Show fewer' : `Show all ${s.rows.length} stats`}
          </button>}
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Where {s.off} attacks</h2>
            <InfoButton topic="zones" />
          </div>
          <Segmented label="Pass or run" value={zoneView} onChange={setZoneView} options={[['pass', 'Pass zones'], ['run', 'Run gaps']]} />
          <p className="cap" style={{ marginTop: 8, marginBottom: 8 }}>{s.def} rank by area · blue = soft spot · bar = {s.off} usage</p>
          {zoneView === 'pass' ? <ZoneGrid zones={s.zones} shareOf={s.off} invert /> : <GapStrip gaps={s.gaps} shareOf={s.off} invert />}
        </section>

        {s.players.length > 0 && (
          <section className="card">
            <h2>{s.off} players to watch</h2>
            <p className="cap">Chip = {s.def}'s rank defending the position · blue = soft</p>
            {s.players.map((p) => <PlayerRow key={p.id} p={p} />)}
          </section>
        )}

        <section className="card">
          <details className="more">
            <summary style={{ fontSize: 'var(--fs-title)', color: 'var(--text)', fontWeight: 650, padding: 0 }}>
              Injury report <span className="small" style={{ fontWeight: 400 }}>· {[data.away, data.home].map((t) => `${t} ${(data.injuries[t] || []).length}`).join(' · ')}</span>
            </summary>
            {[data.away, data.home].map((t) => {
              const list = data.injuries[t] || []
              return (
                <div key={t} style={{ marginTop: 10 }}>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{t}</div>
                  {list.length === 0
                    ? <div className="small">Nobody listed.</div>
                    : list.map((i) => <div key={i.name} className="small" style={{ color: 'var(--text2)' }}><b>{i.status}</b> · {i.name} ({i.pos}){i.injury ? ` · ${i.injury}` : ''}</div>)}
                </div>
              )
            })}
          </details>
        </section>
      </main>
    </>
  )
}
