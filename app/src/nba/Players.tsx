import { useState } from 'react'
import { PctBar, WeekBars } from '../charts'
import { ZoneBars } from '../court'
import { fmt, href, ordinal, useData, useFollow } from '../lib'
import type { PlayerTable, SearchIndex } from '../types'
import { ChipRow, ErrorBox, Header, Icon, InfoButton, Loading, Rank, Segmented } from '../ui'
import { ComboCard } from './Combos'
import { dayLabel } from './Home'
import type { NbaPlayer } from './types'

const POS = ['G', 'F', 'C'] as const
const POS_NAME: Record<string, string> = { G: 'guards', F: 'forwards', C: 'centers' }

export function NbaPlayersList() {
  const { data: idx } = useData<SearchIndex>('nba/search.json')
  const [pos, setPos] = useState<(typeof POS)[number]>('G')
  const { data, error } = useData<PlayerTable>(`nba/players/${pos}.json`)
  const [sort, setSort] = useState('vol')
  const [all, setAll] = useState(false)
  const { follow } = useFollow()
  if (error) return <><Header back={false} /><main><ErrorBox msg={error} /></main></>
  const followed = idx ? idx.players.filter((p) => follow.players.includes('nba:' + p.id)) : []
  const rows = data ? [...data.rows].sort((a, b) => (sort === 'vol' ? b.vol - a.vol : (b.p[sort] ?? -1) - (a.p[sort] ?? -1))) : []
  return (
    <>
      <Header back={false} />
      <main>
        <div className="row" style={{ justifyContent: 'space-between', margin: '4px 0 12px' }}>
          <h1 style={{ fontSize: 22, margin: 0 }}>NBA players</h1>
          <a className="iconbtn" href={href('nba', 'search')} aria-label="Search players"><Icon name="search" /></a>
        </div>
        {followed.length > 0 && (
          <>
            <h2 className="section-title">Following</h2>
            <div className="card" style={{ padding: '4px 14px' }}>
              {followed.map((p) => (
                <a key={p.id} className="list-link" href={href('nba', 'player', p.id)}><span className="grow"><b>{p.name}</b> <span className="small">{p.pos} · {p.team}</span></span><span className="chev">›</span></a>
              ))}
            </div>
          </>
        )}
        <Segmented label="Position" value={pos} onChange={(p) => { setPos(p); setSort('vol'); setAll(false) }} options={[['G', 'Guards'], ['F', 'Forwards'], ['C', 'Centers']]} />
        {!data ? <Loading /> : (
          <section className="card" style={{ padding: '8px 10px', overflowX: 'auto' }}>
            <p className="cap" style={{ padding: '0 4px' }}>Qualified {POS_NAME[pos]} · small text = percentile · tap a header to sort</p>
            <table className="tbl roster">
              <thead><tr>
                <th><button aria-pressed={sort === 'vol'} onClick={() => setSort('vol')}>Player{sort === 'vol' ? ' ↓' : ''}</button></th>
                {data.cols.map((c) => <th key={c.id}><button aria-pressed={sort === c.id} onClick={() => setSort(c.id)}>{c.label}{sort === c.id ? ' ↓' : ''}</button></th>)}
              </tr></thead>
              <tbody>
                {(all ? rows : rows.slice(0, 40)).map((r) => (
                  <tr key={r.id}>
                    <td className="nm"><a href={href('nba', 'player', r.id)}><b>{r.name}</b><span className="sub">{r.team}{r.notable.length > 0 && <span className="tag" title={r.notable.join(', ')}>changing</span>}</span></a></td>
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

export default function NbaPlayerPage({ id }: { id: string }) {
  const { data, error } = useData<NbaPlayer>(`nba/player/${id}.json`)
  const [metric, setMetric] = useState<string | null>(null)
  const [picked, setPicked] = useState<number | null>(null)
  const { follow, toggle } = useFollow()
  if (error) return <><Header title="Player" /><main><ErrorBox msg={error} /></main></>
  if (!data) return <><Header title="Player" /><main><Loading /></main></>
  const m = data.seriesMetrics.find((x) => x.id === metric) ?? data.seriesMetrics[0]
  const points = data.weeks.map((w) => ({ week: Number(w.week), v: (w[m.id] as number | null) ?? null, opp: String(w.opp ?? '') }))
  const pw = picked != null ? data.weeks.find((w) => Number(w.week) === picked) : null
  const key = 'nba:' + data.id
  const followed = follow.players.includes(key)
  const notable = data.change.filter((c) => c.notable)
  const last = data.name.split(' ').slice(-1)[0]
  return (
    <>
      <Header title={data.name} sub={<><a href={href('nba', 'team', data.team)} className="link">{data.teamName}</a> · {data.pos} · {data.games} games</>}
        right={<button className="iconbtn" aria-label={followed ? 'Unfollow player' : 'Follow player'} aria-pressed={followed} onClick={() => toggle('players', key)} style={{ color: followed ? 'var(--accent)' : undefined }}><Icon name="star" fill={followed} /></button>} />
      <main>
        {(data.missed > 0 || (data.recentMin != null && data.season.mpg != null && Math.abs(data.recentMin - data.season.mpg) >= 4)) && (
          <div className="ctx">
            {data.missed > 0 && <span className="chip">Missed {data.team}'s last {data.missed} game{data.missed > 1 ? 's' : ''}</span>}
            {data.recentMin != null && data.season.mpg != null && Math.abs(data.recentMin - data.season.mpg) >= 4 && (
              <span className="chip">Minutes, last 5: {data.recentMin.toFixed(1)} (season {data.season.mpg.toFixed(1)})</span>
            )}
          </div>
        )}

        <section className="card hero">
          <div className="card-head"><h2>Season percentiles vs {POS_NAME[data.pos]}</h2><InfoButton topic="percentile" /></div>
          <p className="cap" style={{ marginBottom: 6 }}>{data.qualified ? `vs ${data.nQualified} ${POS_NAME[data.pos]} · 50 = median · all minutes` : `Not ranked yet: needs ${data.minSample}`}</p>
          {data.percentiles.map((r) => (
            <div key={r.id} className="pctrow" style={{ gridTemplateColumns: '104px minmax(0,1fr) 92px' }}>
              <span>{r.label}</span>
              <PctBar pct={r.pct} tier={r.tier} />
              <span className="pv num">{r.val}</span>
            </div>
          ))}
        </section>

        <section className="card">
          <div className="card-head"><h2>Shot profile</h2><InfoButton topic="nba-court" /></div>
          <p className="cap">Length = his shot share · color = his pts/shot vs league</p>
          <ZoneBars zones={data.zones} goodWhen="high" who="him" shareLabel="His shot share" ppsLabel="Pts/shot" />
        </section>

        {data.next && (
          <a className="card" href={href('nba', 'game', data.next.game_id)} style={{ display: 'block' }}>
            <div className="card-head"><h2>Next: {data.next.home ? 'vs' : '@'} {data.next.opp} · {dayLabel(data.next.date)}</h2><span className="chev">›</span></div>
            <p className="cap" style={{ marginBottom: 4 }}>{data.next.rest} · blue = soft spot for {last}</p>
            {data.next.rows.filter((r) => !r.label.includes(' pace')).map((r) => (
              <div key={r.label} className="row" style={{ fontSize: 13, padding: '5px 0', borderTop: '1px solid var(--line)' }}>
                <span className="grow">{r.label} <span className="small">{r.val}</span></span>
                <Rank r={r.rank} tier={r.tier} small>{r.rankTxt}</Rank>
              </div>
            ))}
          </a>
        )}

        <section className="card">
          <div className="card-head"><h2>Last 5 games vs the 5 before</h2><InfoButton topic="change" /></div>
          {data.change.length === 0 ? <p className="cap">Needs at least 8 games.</p>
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

        {data.box && <ComboCard box={data.box} />}

        <section className="card">
          <div className="card-head"><h2>Game by game</h2><InfoButton topic="trend" /></div>
          <ChipRow label="Metric" value={m.id} onChange={setMetric} options={data.seriesMetrics.map((s) => [s.id, s.label])} />
          <WeekBars points={points} throughWeek={data.teamGames} unit={m.unit === 'min' ? 'num' : m.unit} season={data.season[m.id] ?? null} onPick={(w) => setPicked(picked === w ? null : w)} picked={picked} />
          {pw && <div className="small" style={{ marginTop: 6 }}>Team game {picked} vs {String(pw.opp)}: <b>{fmt(m.unit === 'min' ? 'num' : m.unit, pw[m.id] as number | null)}</b> {m.label.toLowerCase()}</div>}
        </section>

        <section className="card" style={{ overflowX: 'auto' }}>
          <h2>Recent games</h2>
          <p className="cap">Opp rank = defensive rating · blue = soft</p>
          <table className="tbl log" style={{ marginTop: 6 }}>
            <thead><tr><th>Date</th><th style={{ textAlign: 'left' }}>Opp</th><th>Min</th><th>Pts</th><th>Reb</th><th>Ast</th><th>FG</th><th>3P</th><th>TS</th></tr></thead>
            <tbody>
              {data.log.map((l) => (
                <tr key={l.date}>
                  <td className="small">{dayLabel(l.date).replace(/^\w+, /, '').replace(/^\w+ /, (x) => x.slice(0, 1) + ' ')}</td>
                  <td style={{ textAlign: 'left' }}><b>{l.home ? '' : '@'}{l.opp}</b> <span className={`rk sm ${l.oppTier}`} style={{ minWidth: 0, padding: '0 2px' }}>{l.oppDefRank}</span></td>
                  {(l.c ?? []).map((v, k) => <td key={k} style={k === 1 ? { fontWeight: 600 } : undefined}>{v}</td>)}
                  <td style={{ color: l.ts == null ? undefined : l.ts >= 0.65 ? 'var(--good)' : l.ts <= 0.45 ? 'var(--bad)' : undefined }}>{l.ts == null ? '—' : Math.round(l.ts * 100)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </main>
    </>
  )
}
