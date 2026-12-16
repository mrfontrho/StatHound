import { createContext, lazy, Suspense, useContext, useEffect, useState, type ReactNode } from 'react'
import { href, useData, useLeague, useRoute } from './lib'
import type { Meta } from './types'
import { LearnTopic } from './learn'

// ---------- icons (inline stroke SVG) ----------
const paths: Record<string, ReactNode> = {
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></>,
  back: <path d="M15 5l-7 7 7 7" />,
  week: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  team: <path d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z" />,
  player: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4-6 8-6s7 2 8 6" /></>,
  learn: <><path d="M4 5h7a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H4z" /><path d="M20 5h-5a3 3 0 0 0-3 3" /><path d="M20 5v13h-6" /></>,
  star: <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  share: <path d="M12 3v13M7 8l5-5 5 5M5 14v6h14v-6" />,
}
export function Icon({ name, size = 20, fill = false }: { name: string; size?: number; fill?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  )
}
export function Logo() {
  // Area Hound: a trend line whose shaded area rises into a dog's head; the nose is the last data point
  return (
    <svg width="26" height="26" viewBox="4 20 108 90" aria-hidden="true">
      <defs><linearGradient id="sh-logo-g" gradientUnits="userSpaceOnUse" x1="10" y1="0" x2="78" y2="0"><stop offset="0" stopColor="#5AA9FF" stopOpacity="0.2" /><stop offset="0.6" stopColor="#5AA9FF" stopOpacity="0.55" /><stop offset="1" stopColor="#5AA9FF" /></linearGradient></defs>
      <path d="M10 104 L10 88 L28 74 L40 82 L56 60 L58 42 C60 30 66 26 76 28 L86 34 L101 39 C108 41 108 49 101 51 L86 54 L82 64 L82 104 Z" fill="url(#sh-logo-g)" />
      <path d="M10 88 L28 74 L40 82 L56 60 L58 42 C60 30 66 26 76 28 L86 34 L101 39" fill="none" stroke="currentColor" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="104" cy="45" r="9" fill="#F59E4B" />
    </svg>
  )
}

// ---------- how-to-read sheet ----------
const SheetCtx = createContext<(topic: string) => void>(() => {})
export function SheetProvider({ children }: { children: ReactNode }) {
  const [topic, setTopic] = useState<string | null>(null)
  useEffect(() => {
    if (!topic) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setTopic(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [topic])
  return (
    <SheetCtx.Provider value={setTopic}>
      {children}
      {topic && (
        <div className="sheet-bg" onClick={() => setTopic(null)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label="How to read" onClick={(e) => e.stopPropagation()}>
            <span className="grabber" aria-hidden="true" />
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h2 style={{ margin: 0, fontSize: 19 }}>How to read</h2>
              <button className="iconbtn" aria-label="Close" onClick={() => setTopic(null)} style={{ marginRight: -10 }}><Icon name="close" /></button>
            </div>
            <LearnTopic id={topic} />
            <button className="btn" onClick={() => setTopic(null)}>Got it</button>
          </div>
        </div>
      )}
    </SheetCtx.Provider>
  )
}
export function InfoButton({ topic, label = 'How to read this' }: { topic: string; label?: string }) {
  const open = useContext(SheetCtx)
  return <button className="iconbtn" aria-label={label} onClick={() => open(topic)}><Icon name="info" /></button>
}

// ---------- share (QR code sheet; the encoder loads only when opened) ----------
const ShareSheet = lazy(() => import('./share'))
function ShareButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className="iconbtn" aria-label="Share StatHound" onClick={() => setOpen(true)}><Icon name="share" /></button>
      {open && <Suspense fallback={null}><ShareSheet onClose={() => setOpen(false)} /></Suspense>}
    </>
  )
}

// ---------- layout ----------
export function Header({ title, sub, back = true, right }: { title?: ReactNode; sub?: ReactNode; back?: boolean; right?: ReactNode }) {
  const league = useLeague()
  const { data: meta } = useData<Meta>(league === 'nfl' ? 'meta.json' : null)
  const { data: nmeta } = useData<{ through: string; generatedAt: string }>(league === 'nba' ? 'nba/meta.json' : null)
  return (
    <header className="hdr">
      <div className="hdr-row">
        {back ? (
          <button className="iconbtn" aria-label="Back" onClick={() => (history.length > 1 ? history.back() : (location.hash = '#/'))}><Icon name="back" size={22} /></button>
        ) : (
          <a className="brand" href={league === 'nba' ? href('nba') : href()}><Logo />StatHound</a>
        )}
        <div className="grow" style={{ paddingLeft: back ? 0 : 4 }}>
          {back && title && <h1>{title}</h1>}
          {back && sub && <div className="sub">{sub}</div>}
        </div>
        {right}
        {!back && (
          <nav className="league" aria-label="League">
            <a href={href()} aria-current={league === 'nfl' ? 'page' : undefined} onClick={() => localStorage.setItem('sh-league', 'nfl')}>NFL</a>
            <a href={href('nba')} aria-current={league === 'nba' ? 'page' : undefined} onClick={() => localStorage.setItem('sh-league', 'nba')}>NBA</a>
          </nav>
        )}
        <ShareButton />
        <a className="iconbtn" href={league === 'nba' ? href('nba', 'search') : href('search')} aria-label="Search"><Icon name="search" /></a>
      </div>
      {!back && league === 'nfl' && meta && (
        <div className="fresh">NFL {meta.season} · data through {meta.throughLabel ?? `Week ${meta.throughWeek}`} · updated {new Date(meta.generatedAt).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</div>
      )}
      {!back && league === 'nba' && nmeta && (
        <div className="fresh">NBA · games through {new Date(nmeta.through + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} · updated {new Date(nmeta.generatedAt).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</div>
      )}
    </header>
  )
}

export function TabBar() {
  const route = useRoute()
  const nba = route[0] === 'nba'
  const cur = nba ? route[1] || '' : route[0] || ''
  const tabs = nba ? [
    { to: 'nba', match: ['', 'day', 'game'], label: 'Games', icon: 'week' },
    { to: 'nba/teams', match: ['teams', 'team'], label: 'Teams', icon: 'team' },
    { to: 'nba/players', match: ['players', 'player'], label: 'Players', icon: 'player' },
    { to: 'nba/learn', match: ['learn'], label: 'Learn', icon: 'learn' },
  ] : [
    { to: '', match: ['', 'week', 'matchup'], label: 'This week', icon: 'week' },
    { to: 'teams', match: ['teams', 'team'], label: 'Teams', icon: 'team' },
    { to: 'players', match: ['players', 'player'], label: 'Players', icon: 'player' },
    { to: 'learn', match: ['learn'], label: 'Learn', icon: 'learn' },
  ]
  return (
    <div className="tabbar">
      <nav aria-label="Main">
        {tabs.map((t) => (
          <a key={t.label} href={t.to ? '#/' + t.to : href()} aria-current={t.match.includes(cur) ? 'page' : undefined}>
            <Icon name={t.icon} size={22} />{t.label}
          </a>
        ))}
      </nav>
    </div>
  )
}

/** Rank chip. Filled only at the extremes (within 5 of either end, or `strong`); otherwise tinted text, and
 *  neutral ranks are plain muted text. Pass `n` (teams in the league) when it isn't 32/30 from the route. */
export function Rank({ r, tier, small = false, strong, n, children }: { r?: number | null; tier: string; small?: boolean; strong?: boolean; n?: number; children?: ReactNode }) {
  const league = useLeague()
  const N = n ?? (league === 'nba' ? 30 : 32)
  const ext = strong ?? (r != null ? r <= 5 || r > N - 5 : children != null)
  const cls = `rk ${tier}${small ? ' sm' : ''}${ext && (tier === 'good' || tier === 'bad') ? ' strong' : ''}`
  return <span className={cls}>{children ?? (r == null ? '—' : ordinalShort(r))}</span>
}

/** The screen's headline: one sentence plus up to four KPI tiles and optional fact bullets. */
export function Takeaway({ text, kpis, facts, tone, info, children }: {
  text: ReactNode; kpis?: { k: string; v: ReactNode; m?: ReactNode; tone?: string }[]; facts?: string[]; tone?: string; info?: string; children?: ReactNode
}) {
  return (
    <section className={`card hero${tone ? ' ' + tone : ''}`}>
      <div className="card-head"><p className="take">{text}</p>{info && <InfoButton topic={info} />}</div>
      {kpis && kpis.length > 0 && (
        <div className="kpis">
          {kpis.map((x) => <div key={x.k} className="kpi"><div className="k">{x.k}</div><div className={`v ${x.tone ?? ''}`}>{x.v}</div>{x.m && <div className="m">{x.m}</div>}</div>)}
        </div>
      )}
      {facts && facts.length > 0 && <ul className="facts">{facts.map((f) => <li key={f}>{f}</li>)}</ul>}
      {children}
    </section>
  )
}
function ordinalShort(n: number) {
  const i = Math.round(n), t = i % 100
  return i + (t >= 11 && t <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[i % 10] || 'th')
}

export function Segmented<T extends string>({ options, value, onChange, label }: { options: [T, string][]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="tablist" aria-label={label}>
      {options.map(([v, l]) => (
        <button key={v} role="tab" aria-selected={v === value} onClick={() => onChange(v)}>{l}</button>
      ))}
    </div>
  )
}
export function ChipRow<T extends string>({ options, value, onChange, label }: { options: [T, string][]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map(([v, l]) => <button key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  )
}

export function Loading() { return <><div className="skeleton" /><div className="skeleton" style={{ height: 220 }} /></> }
export function ErrorBox({ msg }: { msg: string }) {
  return <div className="card"><h2>Couldn't load this</h2><p className="cap">{msg}. If you're offline, pages you've opened before still work.</p></div>
}

/** A labeled on/off switch, small enough for a card header. */
export function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle">
      <span>{label}</span>
      <button className="switch sm" role="switch" aria-checked={on} onClick={() => onChange(!on)}><span /></button>
    </label>
  )
}
