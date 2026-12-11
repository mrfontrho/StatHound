export type Tier = 'good' | 'mid' | 'bad' | 'role' | 'style'
export type Polarity = 'higher' | 'lower' | 'role' | 'style'

export interface MetricDef { id: string; label: string; polarity: Polarity; kind: string; unit: string; definition: string; benchmark: string }
export interface Meta {
  season: number; throughWeek: number; throughLabel?: string; upcomingWeek: number | null; weeks: number[]; generatedAt: string
  metrics: MetricDef[]; teams: Record<string, string>; records: Record<string, string>
}
export interface Gap { label: string; oRank: number; dRank: number; metric: string; gap: number }
export interface WatchPlayer { id: string; name: string; pos: string; team: string; stat: string; pct: number; pctTier: Tier; opp: string; oppRank: number; oppTier: Tier; game_id?: string; oppTeam?: string }
export interface Edge { off: string; def: string; o: number; d: number; oVal: string; dVal: string; edge: number }
export interface WeekGame { final: string | null; edges: Edge[]; clash: number; game_id: string; away: string; home: string; awayRecord: string; homeRecord: string; gameday: string; gametime: string; weekday: string; line: string | null; gap: Gap; mismatch: number; mismatchSide: string }
export interface Week { spotlight: { game_id: string; kind: 'mismatch' | 'clash' }[]; week: number; throughWeek: number; pinned: string; games: WeekGame[]; featured: WatchPlayer[] }
export interface RankRow { id: string; label: string; o: number; d: number; oVal: string; dVal: string; o4?: number; d4?: number; oAdj?: number; dAdj?: number }
export interface Zone { depth: string; depthLabel: string; dir: string; epa: number | null; rank: number | null; n: number; share: number }
export interface GapCell { gap: string; label: string; epa: number | null; rank: number | null; share: number; n?: number }
export interface Side { off: string; def: string; rows: RankRow[]; facts: { text: string; kind: string }[]; zones: Zone[]; gaps: GapCell[]; players: WatchPlayer[]; trend: string; sos: string; mismatch?: number }
export interface Injury { name: string; pos: string; status: string; injury: string }
export interface Matchup { game_id: string; week: number; away: string; home: string; awayName: string; homeName: string; awayRecord: string; homeRecord: string; gameday: string; gametime: string; weekday: string; line: string | null; sides: Side[]; injuries: Record<string, Injury[]>; throughWeek: number }
export interface Chip { id: string; title: string; sub: string; val?: string; rank?: number; pos?: number; lo?: string; hi?: string }
export interface EffCard { id: string; label: string; val: string; rank: number; tier: Tier }
export interface Trend { title: string; sub: string; points: { week: number; v: number }[]; league: number; unit: string; invert: boolean }
export interface TeamView {
  team: string; name: string; record: string; throughWeek: number
  offense: { chips: Chip[]; eff: EffCard[]; proe: { down: number; dist: string; v: number | null; n: number }[]; trend: Trend; zones: Zone[]; gaps: GapCell[]; sos: number; adjRank: number; last4Rank: number }
  defense: { chips: Chip[]; eff: EffCard[]; zones: Zone[]; gaps: GapCell[]; trend: Trend; sos: number; adjRank: number; last4Rank: number }
  schedule: { week: number; opp: string; home: boolean; result: string | null; game_id: string; oppOffRank: number; oppDefRank: number }[]
}
export interface PctRow { id: string; label: string; val: string; pct: number | null; polarity: Polarity; tier: Tier }
export interface Change { metric: string; label: string; polarity: Polarity; now: string; prior: string; delta: string; diff: number; notable: boolean; se?: number | null }
export interface PlayerView {
  id: string; name: string; pos: string; team: string; teamName: string; games: number; qualified: boolean; nQualified: number; minSample: string
  seriesMetrics: { id: string; label: string; unit: string; polarity: Polarity }[]
  weeks: Record<string, number | string | null>[]; season: Record<string, number | null>
  percentiles: PctRow[]; change: Change[]
  log: { week: number; opp: string; line: string; c?: (number | string)[]; epa: number | null; oppDefRank: number; oppTier: Tier; ot?: boolean }[]; logCols?: string[]
  next: { opp: string; home: boolean; game_id: string; weekday: string; bye?: boolean; rows: { label: string; rank: number | null; rankTxt: string; tier: Tier }[] } | null
  epaUnit: string; lgEpa?: number; throughWeek: number
  /** every game, oldest first: see nflstats.tsx for the columns */
  box?: (string | number)[][]; oppRanks?: Record<string, Record<string, number>>
}
export interface SearchIndex { players: { id: string; name: string; pos: string; team: string; vol: number }[]; teams: { id: string; name: string }[] }
export interface TeamsTable { throughWeek: number; lgEpa: number; rows: { team: string; name: string; record: string; offEpa: number; defEpa: number; offAdj: number; defAdj: number; offSucc: number; defSucc: number; proe: number | null; rk: Record<string, number> }[] }
export interface PlayerTable { pos: string; minSample: string; cols: { id: string; label: string; unit: string; polarity: Polarity }[]; rows: { id: string; name: string; team: string; v: Record<string, number | null>; p: Record<string, number | null>; vol: number; notable: string[] }[] }
