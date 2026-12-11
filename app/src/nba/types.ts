import type { CourtZone } from '../court'
import type { Change, MetricDef, PctRow, RankRow, Tier, WatchPlayer } from '../types'

export interface NbaMeta {
  league: 'nba'; season: string; through: string; today: string; days: string[]; generatedAt: string
  metrics: MetricDef[]; hca: number; ratingSd: number; garbage: string; teams: Record<string, string>; short: Record<string, string>; records: Record<string, string>; nTeams: number; games: number
}
export interface NbaEdge { off: string; def: string; o: number; d: number; oVal: string; dVal: string; hVal: string; edge: number; band: number; clear: boolean; clash: number }
export interface NbaOut { id: string; name: string; mpg: number; missed: number; txt: string }
export type NbaCard = WatchPlayer & { usg: number; gap: number; gapTxt: string; zone: string; out: number }
export interface NbaFinal { away: number; home: number }
export interface NbaDayGame { game_id: string; away: string; home: string; awayRecord: string; homeRecord: string; start: string; final: NbaFinal | null; edges: NbaEdge[]; mismatch: number; clash: number; b2b: string[]; out: number[] }
export interface NbaDay { date: string; through: string; games: NbaDayGame[]; spotlight: { game_id: string; kind: 'mismatch' | 'clash' }[]; featured: (NbaCard & { game_id: string; oppTeam: string })[]; hca: number }
export interface NbaSide { off: string; def: string; rows: RankRow[]; facts: { text: string; kind: string }[]; zones: CourtZone[]; players: NbaCard[]; trend: string; sos: string; mismatch: number; edge: NbaEdge
  shotQ: { o: number; oRank: number; d: number; dRank: number }; out: NbaOut[] }
export interface NbaGame {
  game_id: string; away: string; home: string; awayName: string; homeName: string; awayRecord: string; homeRecord: string; start: string; date: string; final: NbaFinal | null; hca: number
  sides: NbaSide[]; rest: string[]; restDays: (number | null)[]; through: string; pace: { team: string; v: number; rank: number }[]
}
export interface NbaChip { id: string; title: string; sub: string; rank?: number; pos?: number; lo?: string; hi?: string }
export interface NbaEff { id: string; label: string; val: string; rank: number; tier: Tier }
export interface NbaSched { date: string; opp: string; home: boolean; result: string | null; game_id: string; rest: number | null; oppNetRank: number }
export interface NbaTeam {
  team: string; name: string; record: string; through: string; net: string; netRank: number; adjNet: string; adjNetRank: number; net10Rank: number; sosRank: number
  offense: { chips: NbaChip[]; eff: NbaEff[]; zones: CourtZone[]; adjRank: number; last10Rank: number }
  defense: { chips: NbaChip[]; eff: NbaEff[]; zones: CourtZone[]; adjRank: number; last10Rank: number }
  trend: { title: string; sub: string; points: { week: number; v: number }[]; league: number; unit: string; invert: boolean }
  out: NbaOut[]; upcoming: NbaSched[]; results: NbaSched[]
}
export interface NbaTeamsTable {
  through: string; lgRtg: number
  rows: { team: string; name: string; record: string; offAdj: number; defAdj: number; net: number; adjNet: number; ortg: number; drtg: number; pace: number; three: number; rk: Record<string, number> }[]
}
export interface NbaPlayer {
  id: string; name: string; pos: string; team: string; teamName: string; games: number; qualified: boolean; nQualified: number; minSample: string
  seriesMetrics: { id: string; label: string; unit: string; polarity: string }[]
  weeks: Record<string, number | string | null>[]; season: Record<string, number | null>; teamGames: number
  percentiles: PctRow[]; change: Change[]; missed: number; recentMin: number | null; attempts: Record<string, number>
  log: { date: string; opp: string; home: boolean; line: string; c?: (number | string)[]; ts: number | null; oppDefRank: number; oppTier: Tier; ot?: boolean }[]
  zones: CourtZone[]
  box?: (string | number)[][]; oppRanks?: Record<string, number>
  next: { opp: string; home: boolean; game_id: string; date: string; rest: string; rows: { label: string; rank: number; val: string; tier: Tier; rankTxt: string }[] } | null
  through: string
}
