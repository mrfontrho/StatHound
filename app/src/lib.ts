import { useEffect, useState, useSyncExternalStore } from 'react'

// ---------- data loading (memory cache; the service worker handles offline) ----------
const cache = new Map<string, Promise<unknown>>()
export function load<T>(path: string): Promise<T> {
  if (!cache.has(path)) {
    cache.set(path, fetch(`./data/${path}`).then((r) => {
      if (!r.ok) throw new Error(`${r.status} ${path}`)
      return r.json()
    }).catch((e) => { cache.delete(path); throw e }))
  }
  return cache.get(path) as Promise<T>
}

export function useData<T>(path: string | null): { data: T | null; error: string | null } {
  const [state, setState] = useState<{ data: T | null; error: string | null; path: string | null }>({ data: null, error: null, path: null })
  useEffect(() => {
    if (!path) return
    let live = true
    load<T>(path).then((d) => live && setState({ data: d, error: null, path }), (e) => live && setState({ data: null, error: String(e), path }))
    return () => { live = false }
  }, [path])
  return state.path === path ? state : { data: null, error: null }
}

// ---------- hash router ----------
function subscribe(cb: () => void) { window.addEventListener('hashchange', cb); return () => window.removeEventListener('hashchange', cb) }
export function useRoute(): string[] {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => '')
  return hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent)
}
/** Which league the current screen belongs to: NBA routes live under #/nba/... */
export function useLeague(): 'nfl' | 'nba' {
  return useRoute()[0] === 'nba' ? 'nba' : 'nfl'
}
/** Tier for a rank out of n teams (top third good, bottom third bad). */
export const rankTierN = (r: number | null | undefined, n: number) => (r == null ? 'mid' : r <= Math.round(n / 3) ? 'good' : r > n - Math.round(n / 3) ? 'bad' : 'mid')
export const oppTierN = (r: number | null | undefined, n: number) => (r == null ? 'mid' : rankTierN(n + 1 - r, n))
export const href = (...parts: (string | number)[]) => '#/' + parts.map((p) => encodeURIComponent(String(p))).join('/')

// ---------- formatting ----------
const MINUS = '−'
export function fmt(unit: string, v: number | null | undefined, signed = false): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—'
  const digits = unit === 'pct' ? 3 : unit === 'epa' ? 2 : 1
  if (Math.abs(v) < 0.5 * 10 ** -digits) v = 0 // never show '−0.0'
  let s: string
  if (unit === 'pct') s = (signed && v > 0 ? '+' : '') + (v * 100).toFixed(1) + '%'
  else if (unit === 'epa') s = (v > 0 ? '+' : '') + v.toFixed(2)
  else if (unit === 'cpoe') s = (v > 0 ? '+' : '') + v.toFixed(1)
  else if (unit === 'sec') s = v.toFixed(1) + 's'
  else s = v.toFixed(1)
  return s.replace('-', MINUS)
}
export function ordinal(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—'
  const i = Math.round(n), t = i % 100
  const suf = t >= 11 && t <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[i % 10] || 'th'
  return i + suf
}
export const rankTier = (r: number | null | undefined) => (r == null ? 'mid' : r <= 10 ? 'good' : r >= 23 ? 'bad' : 'mid')
/** Color an opponent's rank from the point of view of the team/player on screen:
 *  a bad opponent unit (high rank number) is good news, so it's blue. */
export const oppTier = (r: number | null | undefined) => (r == null ? 'mid' : rankTier(33 - r))
export function kickoff(gameday: string, gametime: string, weekday: string) {
  const [h, m] = (gametime || '13:00').split(':').map(Number)
  const ap = h >= 12 ? 'PM' : 'AM'
  const hh = ((h + 11) % 12) + 1
  const d = new Date(gameday + 'T12:00:00')
  const md = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  return `${weekday.slice(0, 3)} ${md} · ${hh}:${String(m).padStart(2, '0')} ${ap} ET`
}

// ---------- follows (local only) ----------
const KEY = 'sh-follow'
type Follow = { players: string[]; teams: string[] }
function readFollow(): Follow { try { return JSON.parse(localStorage.getItem(KEY) || '') } catch { return { players: [], teams: [] } } }
let follow = readFollow()
const subs = new Set<() => void>()
export function useFollow() {
  const f = useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb) }, () => follow)
  const toggle = (kind: 'players' | 'teams', id: string) => {
    const list = f[kind].includes(id) ? f[kind].filter((x) => x !== id) : [...f[kind], id]
    follow = { ...f, [kind]: list }
    localStorage.setItem(KEY, JSON.stringify(follow))
    subs.forEach((s) => s())
  }
  return { follow: f, toggle }
}

export function useLocalFlag(key: string, initial: boolean): [boolean, (v: boolean) => void] {
  const [v, setV] = useState(() => { const s = localStorage.getItem(key); return s === null ? initial : s === '1' })
  return [v, (nv: boolean) => { localStorage.setItem(key, nv ? '1' : '0'); setV(nv) }]
}
