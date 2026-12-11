import { useData } from '../lib'
import { StatLines, cols as c, type BoxRow, type StatDef as Def, type StatLinesConfig } from '../statlines'

/** One game: [date, opp, home (0/1), min, pts, reb, ast, 3pm, 3pa, fgm, fga, ftm, fta, stl, blk, tov, usg_num, usg_den, team rest days (-1 unknown)] */
export type { BoxRow }
/** Second file: per-game quarter lines ([min, pts, reb, ast, 3pm, 3pa, fgm, fga, ftm, fta, stl, blk, tov] per period) and shots. */
export interface PlayerMore { q: (number[][] | null)[]; shots: number[][] }


const SINGLES: Record<string, Def> = {
  PTS: { label: 'Points', num: c(4) }, REB: { label: 'Rebounds', num: c(5) }, AST: { label: 'Assists', num: c(6) },
  '3PM': { label: '3-pointers made', num: c(7) }, STL: { label: 'Steals', num: c(13) }, BLK: { label: 'Blocks', num: c(14) },
  TOV: { label: 'Turnovers', num: c(15) }, MIN: { label: 'Minutes', num: c(3) }, FGM: { label: 'Field goals made', num: c(9) },
  FGA: { label: 'Field-goal attempts', num: c(10) }, '3PA': { label: '3-point attempts', num: c(8) },
  FTM: { label: 'Free throws made', num: c(11) }, FTA: { label: 'Free-throw attempts', num: c(12) },
}
const COMBOS: Record<string, Def> = {
  PRA: { label: 'Pts + Reb + Ast', num: c(4, 5, 6) }, PR: { label: 'Pts + Reb', num: c(4, 5) }, PA: { label: 'Pts + Ast', num: c(4, 6) },
  RA: { label: 'Reb + Ast', num: c(5, 6) }, 'STL+BLK': { label: 'Steals + Blocks', num: c(13, 14) },
}
const RATES: Record<string, Def> = {
  'TS%': { label: 'True shooting %', num: c(4), den: [[10, 2], [12, 0.88]], pct: true, minDen: 10, minLabel: '5 shots' },
  'FG%': { label: 'Field-goal %', num: c(9), den: c(10), pct: true, minDen: 5, minLabel: '5 shots' },
  '3P%': { label: '3-point %', num: c(7), den: c(8), pct: true, minDen: 3, minLabel: '3 attempts' },
  'FT%': { label: 'Free-throw %', num: c(11), den: c(12), pct: true, minDen: 2, minLabel: '2 attempts' },
  'USG%': { label: 'Usage rate', num: c(16), den: c(17), pct: true, fullGame: true },
  'PTS/36': { label: 'Points per 36 minutes', num: [[4, 36]], den: c(3), minDen: 6, minLabel: '6 minutes' },
  '3PA/36': { label: '3-point attempts per 36', num: [[8, 36]], den: c(3), minDen: 6, minLabel: '6 minutes' },
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
const short = (d: string | number) => new Date(String(d) + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

const NBA: StatLinesConfig = {
  groups: [['Stat', SINGLES], ['Combo', COMBOS], ['Rate', RATES]], defaultStat: 'PRA', topic: 'nba-combos',
  windows: [10, 5], ranges: [['10', 'Last 10'], ['20', 'Last 20'], ['all', 'Season']], defaultRange: '20', unit: 'games',
  when: (b) => short(b[0]),
  detail: (p) => [`${p[4]} pts`, `${p[5]} reb`, `${p[6]} ast`, `${p[13] ?? 0} stl`, `${p[14] ?? 0} blk`, `${p[15] ?? 0} tov`,
    `${p[9] ?? '–'}-${p[10] ?? '–'} FG`, `${p[7] ?? '–'}-${p[8] ?? '–'} 3P`, `${p[11] ?? '–'}-${p[12] ?? '–'} FT`].map((t) => t.replace('-', '\u2011')),
  playing: (b) => Number(b[3]) / 48, playingLabel: 'minutes (of 48)', playingShort: 'min', playingText: (b) => `${b[3]} min`,
  rest: (b) => Number(b[18] ?? -1),
  footer: (rows, whole, inPart) => ` · Minutes${whole ? '' : ` ${inPart}`}, last 10: ${avg(rows.slice(-10).map((b) => Number(b[3]))).toFixed(1)}`,
}

/** Any box-score stat, combo (PRA, PR, PA, RA, steals + blocks) or rate, for the whole game or one half or quarter. */
export function ComboCard({ box, id, through, oppRanks, nextOpp }: { box: BoxRow[]; id: string; through?: string; oppRanks?: Record<string, number>; nextOpp?: string | null }) {
  const { data: more } = useData<PlayerMore>(`nba/player/more/${id}.json`)
  return <StatLines box={box} q={more?.q ?? null} cfg={{ ...NBA, through: through ? short(through) : undefined }} oppRanks={oppRanks} nextOpp={nextOpp} />
}
