import { useState } from 'react'
import { PctBar, WeekBars } from '../charts'
import { fmt, href, ordinal, useData, useFollow } from '../lib'
import type { PlayerTable, PlayerView, SearchIndex } from '../types'
import { ChipRow, ErrorBox, Header, Icon, InfoButton, Loading, Rank, Segmented } from '../ui'

const POS = ['QB', 'RB', 'WR', 'TE'] as const

export function PlayersList() {
  const { data: idx } = useData<SearchIndex>('search.json')
  const [pos, setPos] = useState<(typeof POS)[number]>('WR')
  const { data, error } = useData<PlayerTable>(`players/${pos}.json`)
  const [sort, setSort] = useState<string>('vol')
  const [all, setAll] = useState(false)
  const { follow } = useFollow()
  if (error) return <><Header back={false} /><main><ErrorBox msg={error} /></main></>
  const followed = idx ? idx.players.filter((p) => follow.players.includes(p.id)) : []
  const rows = data ? [...data.rows].sort((a, b) => sort === 'vol' ? b.vol - a.vol : ((b.p[sort] ?? -1) - (a.p[sort] ?? -1))) : []
  return (
    <>
      <Header back={false} />
      <main>
        <div className="row" style={{ justifyContent: 'space-between', margin: '4px 0 12px' }}>
          <h1 style={{ fontSize: 22, margin: 0 }}>Players</h1>
          <a className="iconbtn" href={href('search')} aria-label="Search players"><Icon name="search" /></a>
        </div>
        {followed.length > 0 && (
          <>
            <h2 className="section-title">Following</h2>
            <div className="card" style={{ padding: '4px 14px' }}>
              {followed.map((p) => <PlayerLink key={p.id} p={p} />)}
            </div>
          </>
        )}
        <Segmented label="Position" value={pos} onChange={(p) => { setPos(p); setSort('vol') }} options={POS.map((p) => [p, p])} />
        {!data ? <Loading /> : (
          <section className="card" style={{ padding: '8px 10px', overflowX: 'auto' }}>
            <p className="cap" style={{ padding: '0 4px' }}>Qualified {pos}s · small text = percentile · tap a header to sort</p>
            <table className="tbl roster">
              <thead><tr>
                <th><button aria-pressed={sort === 'vol'} onClick={() => setSort('vol')}>Player{sort === 'vol' ? ' ↓' : ''}</button></th>
                {data.cols.map((c) => <th key={c.id}><button aria-pressed={sort === c.id} onClick={() => setSort(c.id)}>{c.label}{sort === c.id ? ' ↓' : ''}</button></th>)}
              </tr></thead>
              <tbody>
                {(all ? rows : rows.slice(0, 40)).map((r) => (
                  <tr key={r.id}>
                    <td className="nm"><a href={href('player', r.id)}><b>{r.name}</b><span className="sub">{r.team}{r.notable.length > 0 && <span className="tag" title={r.notable.join(', ')}>changing</span>}</span></a></td>
                    {data.cols.map((c) => {
                      const p = r.p[c.id]
                      const t = c.polarity === 'role' || c.polarity === 'style' ? 'role' : p == null ? 'mid' : p >= 80 ? 'good' : p <= 20 ? 'bad' : 'mid'
                      return <td key={c.id} className="num" style={{ color: t === 'good' ? 'var(--good)' : t === 'bad' ? 'var(--bad)' : undefined }}>{fmt(c.unit, r.v[c.id])}<span className="sub">{p == null ? '' : ordinal(p)}</span></td>
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length > 40 && <button className="btn ghost" style={{ marginTop: 8 }} onClick={() => setAll(!all)} aria-expanded={all}>{all ? 'Show top 40' : `Show all ${rows.length}`}</button>}
          </section>
        )}
      </main>
    </>
  )
}

function PlayerLink({ p }: { p: SearchIndex['players'][number] }) {
  return (
    <a className="list-link" href={href('player', p.id)}>
      <span className="grow"><b>{p.name}</b> <span className="small">{p.pos} · {p.team}</span></span>
      <span className="chev">›</span>
    </a>
  )
}

export default function PlayerPage({ id }: { id: string }) {
  const { data, error } = useData<PlayerView>(`player/${id}.json`)
  const [metric, setMetric] = useState<string | null>(null)
  const [picked, setPicked] = useState<number | null>(null)
  const { follow, toggle } = useFollow()
  if (error) return <><Header title="Player" /><main><ErrorBox msg={error} /></main></>
  if (!data) return <><Header title="Player" /><main><Loading /></main></>
  const m = data.seriesMetrics.find((x) => x.id === metric) ?? data.seriesMetrics[0]
  const points = data.weeks.map((w) => ({ week: Number(w.week), v: (w[m.id] as number | null) ?? null, opp: String(w.opp ?? '') }))
  const pickedWeek = picked != null ? data.weeks.find((w) => Number(w.week) === picked) : null
  const pickedLog = picked != null ? data.log.find((l) => l.week === picked) : null
  const followed = follow.players.includes(data.id)
  const notable = data.change.filter((c) => c.notable)

  return (
    <>
      <Header
        title={data.name}
        sub={<><a href={href('team', data.team)} className="link">{data.teamName}</a> · {data.pos} · {data.games} games</>}
        right={<button className="iconbtn" aria-label={followed ? 'Unfollow player' : 'Follow player'} aria-pressed={followed} onClick={() => toggle('players', data.id)} style={{ color: followed ? 'var(--accent)' : undefined }}><Icon name="star" fill={followed} /></button>}
      />
      <main>
        <section className="card hero">
          <div className="card-head"><h2>Season percentiles vs {data.pos}s</h2><InfoButton topic="percentile" /></div>
          <p className="cap" style={{ marginBottom: 6 }}>{data.qualified ? `vs ${data.nQualified} qualified ${data.pos}s · 50 = median` : `Not ranked yet: needs ${data.minSample}`}</p>
          {data.percentiles.map((r) => (
            <div key={r.id} className="pctrow">
              <span>{r.label}</span>
              <PctBar pct={r.pct} tier={r.tier} />
              <span className="pv num">{r.val}</span>
            </div>
          ))}
        </section>

        {data.next && (
          <a className="card" href={href('matchup', data.next.game_id)} style={{ display: 'block' }}>
            <div className="card-head"><h2>Next: {data.next.home ? 'vs' : '@'} {data.next.opp} · {data.next.weekday}</h2><span className="chev">›</span></div>
            <p className="cap" style={{ marginBottom: 4 }}>How {data.next.opp} defends it · blue = soft spot</p>
            {data.next.rows.map((r) => (
              <div key={r.label} className="row" style={{ fontSize: 13, padding: '5px 0', borderTop: '1px solid var(--line)' }}>
                <span className="grow">{r.label}</span>
                <Rank r={r.rank} tier={r.tier} small>{r.rankTxt}</Rank>
              </div>
            ))}
          </a>
        )}

        <section className="card">
          <div className="card-head"><h2>Last 4 games vs the 4 before</h2><InfoButton topic="change" /></div>
          {data.change.length === 0 ? <p className="cap">Needs at least 6 games.</p>
            : <p className="cap">{notable.length === 0 ? 'No shift beyond normal noise' : `${notable.length} notable shift${notable.length > 1 ? 's' : ''} (bigger than normal noise)`}</p>}
          <div className="kpis" style={{ gridAutoFlow: 'row', gridTemplateColumns: 'repeat(2, minmax(0,1fr))' }}>
            {data.change.map((c) => (
              <div key={c.metric} className="kpi" style={c.notable ? { boxShadow: 'inset 0 0 0 1px var(--text2)' } : undefined}>
                <div className="k">{c.label}</div>
                <div className="v" style={{ fontSize: 20 }}>{c.now}</div>
                <div className="m">was {c.prior} · {c.delta.split(' ±')[0]}{c.notable ? ' · notable' : ''}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="card-head"><h2>Week by week</h2><InfoButton topic="trend" /></div>
          <ChipRow label="Metric" value={m.id} onChange={(v) => { setMetric(v); }} options={data.seriesMetrics.map((s) => [s.id, s.label])} />
          <WeekBars points={points} throughWeek={data.throughWeek} unit={m.unit} season={data.season[m.id] ?? null} onPick={(w) => setPicked(picked === w ? null : w)} picked={picked} />
          {pickedWeek && <div className="small" style={{ marginTop: 6 }}>Week {picked} vs {String(pickedWeek.opp)}: <b>{fmt(m.unit, pickedWeek[m.id] as number | null)}</b> {m.label.toLowerCase()}{pickedLog ? ` · ${pickedLog.line}` : ''}</div>}
        </section>

        <section className="card" style={{ overflowX: 'auto' }}>
          <h2>Game log</h2>
          <p className="cap">Opp rank = their pass/run defense · blue = soft · EPA colored vs league avg ({fmt('epa', data.lgEpa ?? 0)})</p>
          <table className="tbl log" style={{ marginTop: 6 }}>
            <thead><tr><th>Wk</th><th style={{ textAlign: 'left' }}>Opp</th>{(data.logCols ?? []).map((c) => <th key={c}>{c}</th>)}<th>EPA/{data.epaUnit === 'dropback' ? 'db' : data.epaUnit === 'carry' ? 'car' : 'tgt'}</th></tr></thead>
            <tbody>
              {data.log.map((l) => (
                <tr key={l.week}>
                  <td>{l.week}</td>
                  <td style={{ textAlign: 'left' }}><b>{l.opp}</b> <span className={`rk sm ${l.oppTier}`} style={{ minWidth: 0, padding: '0 2px' }}>{l.oppDefRank ?? ''}</span></td>
                  {(l.c ?? []).map((v, k) => <td key={k}>{v}</td>)}
                  <td style={{ fontWeight: 600, color: l.epa == null ? undefined : l.epa - (data.lgEpa ?? 0) > 0.1 ? 'var(--good)' : l.epa - (data.lgEpa ?? 0) < -0.1 ? 'var(--bad)' : undefined }}>{fmt('epa', l.epa)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </main>
    </>
  )
}
