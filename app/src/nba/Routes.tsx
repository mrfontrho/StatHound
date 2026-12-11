import LearnPage from '../pages/Learn'
import SearchPage from '../pages/Search'
import NbaGamePage from './Game'
import NbaHome from './Home'
import NbaPlayerPage, { NbaPlayersList } from './Players'
import NbaTeamPage, { NbaTeamsList } from './Teams'

export default function NbaRoutes({ r }: { r: string[] }) {
  switch (r[1]) {
    case undefined: return <NbaHome />
    case 'day': return <NbaHome key={r[2]} date={r[2]} />
    case 'game': return <NbaGamePage key={r[2]} id={r[2]} />
    case 'teams': return <NbaTeamsList />
    case 'team': return <NbaTeamPage key={r[2]} abbr={r[2]} />
    case 'players': return <NbaPlayersList />
    case 'player': return <NbaPlayerPage key={r[2]} id={r[2]} />
    case 'learn': return <LearnPage key={r[2] ?? ''} topic={r[2]} league="nba" />
    case 'search': return <SearchPage league="nba" />
    default: return <NbaHome />
  }
}
