import { useState } from 'react'
import { PctBar, WeekBars } from '../charts'
import { ZoneBars } from '../court'
import { fmt, href, ordinal, useData, useFollow } from '../lib'
import type { PlayerTable, SearchIndex } from '../types'
import { ChipRow, ErrorBox, Header, Icon, InfoButton, Loading, Rank, Segmented } from '../ui'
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
            <p className="cap" style={{ padding: '0 4px' }}>Qualified {POS_NAME[pos]} (at least {data.minSample}), sorted by minutes. Small text = percentile vs {POS_NAME[pos]}. <span className="badge">changing</span> = notable shift over the last 5 games.</p>
            <table className="tbl">
              <thead><tr>
                <th><button aria-pressed={sort === 'vol'} onClick={() => setSort('vol')}>Player{sort === 'vol' ? ' ↓' : ''}</button></th>
                {data.cols.map((c) => <th key={c.id}><button aria-pressed={sort === c.id} onClick={() => setSort(c.id)}>{c.label}{sort === c.id ? ' ↓' : ''}</button></th>)}
              </tr></thead>
              <tbody>
                {(all ? rows : rows.slice(0, 40)).map((r) => (
                  <tr key={r.id}>
                    <td style={{ whiteSpace: 'normal' }}><a href={href('nba', 'player', r.id)}><b>{r.name}</b>{r.notable.length > 0 && <span className="badge" title={r.notable.join(', ')}>changing</span>}<span className="sub">{r.team}</span></a></td>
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
        <div className="chips">
          {data.missed > 0 && <span className="chip bad">Missed {data.team}'s last {data.missed} game{data.missed > 1 ? 's' : ''}</span>}
          {data.recentMin != null && data.season.mpg != null && Math.abs(data.recentMin - data.season.mpg) >= 4 && (
            <span className="chip">Minutes, last 5: {data.recentMin.toFixed(1)} (season {data.season.mpg.toFixed(1)})</span>
          )}
        </div>
        {data.next && (
          <a className="card accent" href={href('nba', 'game', data.next.game_id)} style={{ display: 'block' }}>
            <div className="card-head"><h2>Next: {data.next.home ? 'vs' : '@'} {data.next.opp} · {dayLabel(data.next.date)}</h2><span className="chev">›</span></div>
            <p className="cap">{data.next.rest}. Season numbers for how {data.next.opp} defends what {last} does. Blue = a soft spot (good for him); orange = a strength.</p>
            {data.next.rows.map((r) => (
              <div key={r.label} className="row" style={{ fontSize: 13, padding: '4px 0' }}>
                <span className="grow">{r.label} <span className="small">{r.val}</span></span>
                <Rank tier={r.tier} small>{r.rankTxt}</Rank>
              </div>
            ))}
          </a>
        )}

        <section className="card">
          <div className="card-head"><h2>Recent change: last 5 games</h2><InfoButton topic="change" /></div>
          <p className="cap">Last 5 games vs the 5 before, with a ± range for normal game-to-game noise. "Notable" = the change is bigger than that range.</p>
          {data.change.length === 0 && <p className="small">Needs at least 8 games.</p>}
          <div className="grid2" style={{ marginTop: 8 }}>
            {data.change.map((c) => (
              <div key={c.metric} className="stat">
                <div className="small">{c.label}</div>
                <div style={{ fontWeight: 700, fontSize: 18 }}>{c.now}</div>
                <div className="small">was {c.prior}</div>
                <div className="small">{c.delta}{c.notable && <span className="badge">notable</span>}</div>
              </div>
            ))}
          </div>
          {data.change.length > 0 && notable.length === 0 && <p className="note">No shift beyond normal noise.</p>}
        </section>

        <section className="card">
          <div className="card-head"><h2>Game by game</h2><InfoButton topic="trend" /></div>
          <ChipRow label="Metric" value={m.id} onChange={setMetric} options={data.seriesMetrics.map((s) => [s.id, s.label])} />
          <WeekBars points={points} throughWeek={data.teamGames} unit={m.unit === 'min' ? 'num' : m.unit} season={data.season[m.id] ?? null} onPick={(w) => setPicked(picked === w ? null : w)} picked={picked} />
          <div className="small" style={{ minHeight: 36, marginTop: 6 }}>
            {pw ? <>Team game {picked} vs {String(pw.opp)}: <b>{fmt(m.unit === 'min' ? 'num' : m.unit, pw[m.id] as number | null)}</b> {m.label.toLowerCase()}</>
              : <>x-axis = his team's games in order; gaps = he didn't play. Tap a bar for that game.</>}
          </div>
        </section>

        <section className="card">
          <div className="card-head"><h2>Shot profile</h2><InfoButton topic="nba-court" /></div>
          <p className="cap">Bars: share of his shots from each zone. Number and color: his points per shot there vs league (blue = better). All minutes.</p>
          <ZoneBars zones={data.zones} goodWhen="high" who="him" shareLabel="His shot share" ppsLabel="Pts/shot" />
        </section>

        <section className="card">
          <div className="card-head"><h2>Season percentiles vs {POS_NAME[data.pos]}</h2><InfoButton topic="percentile" /></div>
          <p className="cap">{data.qualified ? `Ranked against ${data.nQualified} ${POS_NAME[data.pos]} with at least ${data.minSample}. All minutes, garbage time included. Shooting percentiles need enough attempts (3P: 75, FT: 40, rim: 40); 3P% is ranked after shrinking toward league average.` : `Not enough minutes to rank yet (needs ${data.minSample}).`}</p>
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
          <h2>Recent games</h2>
          <p className="cap">Chip = opponent's defensive-rating rank (blue = soft defense, orange = tough).</p>
          {data.log.map((l) => (
            <div key={l.date} className="list-link" style={{ cursor: 'default' }}>
              <span className="small" style={{ width: 52, whiteSpace: 'nowrap' }}>{dayLabel(l.date).replace(/^\w+, /, '')}</span>
              <div className="grow">
                <div style={{ fontSize: 13 }}><b>{l.home ? 'vs' : '@'} {l.opp}</b> · {l.line}</div>
                <div className="small">TS {fmt('pct', l.ts)}</div>
              </div>
              <Rank r={l.oppDefRank} tier={l.oppTier} small />
            </div>
          ))}
        </section>
      </main>
    </>
  )
}
