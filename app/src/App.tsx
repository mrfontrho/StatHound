import { useEffect } from 'react'
import { useRoute } from './lib'
import LearnPage from './pages/Learn'
import MatchupPage from './pages/Matchup'
import PlayerPage, { PlayersList } from './pages/Player'
import SearchPage from './pages/Search'
import TeamPage, { TeamsList } from './pages/Team'
import WeekPage from './pages/Week'
import { TabBar } from './ui'

function Page({ r }: { r: string[] }) {
  switch (r[0]) {
    case undefined: return <WeekPage />
    case 'week': return <WeekPage key={r[1]} week={Number(r[1])} />
    case 'matchup': return <MatchupPage key={r[1]} id={r[1]} />
    case 'teams': return <TeamsList />
    case 'team': return <TeamPage key={r[1]} abbr={r[1]} />
    case 'players': return <PlayersList />
    case 'player': return <PlayerPage key={r[1]} id={r[1]} />
    case 'learn': return <LearnPage key={r[1] ?? ''} topic={r[1]} />
    case 'search': return <SearchPage />
    default: return <WeekPage />
  }
}

export default function App() {
  const r = useRoute()
  const key = r.join('/')
  useEffect(() => { window.scrollTo(0, 0) }, [key])
  return (
    <div className="app">
      <Page r={r} />
      <TabBar />
    </div>
  )
}
