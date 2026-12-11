import { useState } from 'react'
import { href, useData } from '../lib'
import type { SearchIndex } from '../types'
import { Header, Loading } from '../ui'

export default function SearchPage({ league = 'nfl' }: { league?: 'nfl' | 'nba' }) {
  const nba = league === 'nba'
  const { data } = useData<SearchIndex>(nba ? 'nba/search.json' : 'search.json')
  const link = (...p: string[]) => (nba ? href('nba', ...p) : href(...p))
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase()
  const teams = data && needle ? data.teams.filter((t) => t.id.toLowerCase() === needle || t.name.toLowerCase().includes(needle)).slice(0, 5) : []
  const players = data && needle.length >= 2 ? data.players.filter((p) => p.name.toLowerCase().includes(needle)).sort((a, b) => b.vol - a.vol).slice(0, 25) : []
  return (
    <>
      <Header title={nba ? "Search NBA" : "Search NFL"} />
      <main>
        <input className="search" type="search" autoFocus placeholder="Player or team" aria-label="Search players and teams" value={q} onChange={(e) => setQ(e.target.value)} />
        {!data && <Loading />}
        {(teams.length > 0 || players.length > 0) && (
          <div className="card" style={{ padding: '4px 14px' }}>
            {teams.map((t) => (
              <a key={t.id} className="list-link" href={link('team', t.id)}><b style={{ width: 44 }}>{t.id}</b><span className="grow">{t.name}</span><span className="small">Team</span><span className="chev">›</span></a>
            ))}
            {players.map((p) => (
              <a key={p.id} className="list-link" href={link('player', p.id)}><span className="grow"><b>{p.name}</b> <span className="small">{p.pos} · {p.team}</span></span><span className="chev">›</span></a>
            ))}
          </div>
        )}
        {data && needle.length >= 2 && !teams.length && !players.length && <p className="note">No matches. {nba ? 'Players with at least 60 minutes this season are listed.' : 'Only QBs, RBs, WRs and TEs with snaps this season are listed.'}</p>}
      </main>
    </>
  )
}
