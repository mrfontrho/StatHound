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
            <p className="cap" style={{ padding: '0 4px' }}>Qualified {pos}s (at least {data.minSample}). Small text = percentile vs {pos}s. Tap a header to sort. <span className="badge">changing</span> = notable shift over the last 4 games.</p>
            <table className="tbl">
              <thead><tr>
                <th><button aria-pressed={sort === 'vol'} onClick={() => setSort('vol')}>Player{sort === 'vol' ? ' ↓' : ''}</button></th>
                {data.cols.map((c) => <th key={c.id}><button aria-pressed={sort === c.id} onClick={() => setSort(c.id)}>{c.label}{sort === c.id ? ' ↓' : ''}</button></th>)}
              </tr></thead>
              <tbody>
                {(all ? rows : rows.slice(0, 40)).map((r) => (
                  <tr key={r.id}>
                    <td style={{ whiteSpace: 'normal' }}><a href={href('player', r.id)}><b>{r.name}</b>{r.notable.length > 0 && <span className="badge" title={r.notable.join(', ')}>changing</span>}<span className="sub">{r.team}</span></a></td>
                    {data.cols.map((c) => {
                      const p = r.p[c.id]
                      const t = c.polarity === 'role' || c.polarity === 'style' ? 'role' : p == null ? 'mid' : p >= 60 ? 'good' : p <= 40 ? 'bad' : 'mid'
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
        {data.next && (
          <a className="card accent" href={href('matchup', data.next.game_id)} style={{ display: 'block' }}>
            <div className="card-head"><h2>Next: {data.next.home ? 'vs' : '@'} {data.next.opp} · {data.next.weekday}</h2><span className="chev">›</span></div>
            <p className="cap">Season numbers for how {data.next.opp} defends what {data.name.split(' ').slice(-1)[0]} does. Blue = a soft spot (good for him); orange = a strength.</p>
            {data.next.rows.map((r) => (
              <div key={r.label} className="row" style={{ fontSize: 13, padding: '4px 0' }}>
                <span className="grow">{r.label}</span>
                <Rank tier={r.tier} small>{r.rankTxt}</Rank>
              </div>
            ))}
          </a>
        )}

        <section className="card">
          <div className="card-head"><h2>Recent change: last 4 games</h2><InfoButton topic="change" /></div>
          <p className="cap">Last 4 games vs the 4 before, with a ± range for normal week-to-week noise. "Notable" = the change is bigger than that range.</p>
          {data.change.length === 0 && <p className="small">Needs at least 6 games.</p>}
          <div className="grid2" style={{ marginTop: 8 }}>
            {data.change.map((c) => (
              <div key={c.metric} className="stat">
                <div className="small">{c.label}</div>
                <div style={{ fontWeight: 700, fontSize: 18 }}>{c.now}</div>
                <div className="small">was {c.prior}</div>
                <div className="small" style={{ color: c.notable ? 'var(--text)' : undefined }}>{c.delta}{c.notable && <span className="badge">notable</span>}</div>
              </div>
            ))}
          </div>
          {data.change.length > 0 && notable.length === 0 && <p className="note">No shift beyond normal noise.</p>}
        </section>

        <section className="card">
          <div className="card-head"><h2>Week by week</h2><InfoButton topic="trend" /></div>
          <ChipRow label="Metric" value={m.id} onChange={(v) => { setMetric(v); }} options={data.seriesMetrics.map((s) => [s.id, s.label])} />
          <WeekBars points={points} throughWeek={data.throughWeek} unit={m.unit} season={data.season[m.id] ?? null} onPick={(w) => setPicked(picked === w ? null : w)} picked={picked} />
          <div className="small" style={{ minHeight: 36, marginTop: 6 }}>
            {pickedWeek
              ? <>Week {picked} vs {String(pickedWeek.opp)}: <b>{fmt(m.unit, pickedWeek[m.id] as number | null)}</b> {m.label.toLowerCase()}{pickedLog ? ` · ${pickedLog.line}` : ''}</>
              : <>Tap a bar for that game. Dashed line = season average ({fmt(m.unit, data.season[m.id])}). Gaps = did not play.</>}
          </div>
        </section>

        <section className="card">
          <div className="card-head"><h2>Season percentiles vs {data.pos}s</h2><InfoButton topic="percentile" /></div>
          <p className="cap">
            {data.qualified
              ? `Ranked against ${data.nQualified} ${data.pos}s with at least ${data.minSample}.`
              : `Not enough volume to rank yet (needs ${data.minSample}). Values shown without percentiles.`}
          </p>
          {data.percentiles.map((r) => (
            <div key={r.id} className="pctrow">
              <span className="grow">{r.label}</span>
              <b style={{ textAlign: 'right' }}>{r.val}</b>
              <PctBar pct={r.pct} tier={r.tier} />
              <span className="small" style={{ minWidth: 34, textAlign: 'right' }}>{r.pct == null ? '' : ordinal(r.pct)}</span>
            </div>
          ))}
        </section>

        <section className="card">
          <h2>Game log</h2>
          <p className="cap">Chip = opponent's defensive rank in EPA/play that season (blue = soft defense, orange = tough).</p>
          {data.log.map((l) => (
            <div key={l.week} className="list-link" style={{ cursor: 'default' }}>
              <span className="small" style={{ width: 40, whiteSpace: 'nowrap' }}>Wk {l.week}</span>
              <div className="grow">
                <div style={{ fontSize: 13 }}><b>{l.opp}</b> · {l.line}</div>
                <div className="small">EPA/{data.epaUnit}: {fmt('epa', l.epa)}</div>
              </div>
              <Rank r={l.oppDefRank} tier={l.oppTier} small />
            </div>
          ))}
        </section>
      </main>
    </>
  )
}
