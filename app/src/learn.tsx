import type { ReactNode } from 'react'

export const TOPICS: { id: string; title: string; blurb: string }[] = [
  { id: 'colors', title: 'Colors and ranks', blurb: 'What blue, orange, grey and teal/violet mean' },
  { id: 'trend', title: 'Week-by-week charts', blurb: 'Bars, the 3-game line and the season line' },
  { id: 'matchup', title: 'Matchup rank pairs', blurb: 'Offense rank vs the defense it faces' },
  { id: 'zones', title: 'Zone and gap maps', blurb: 'Where defenses give up yards' },
  { id: 'percentile', title: 'Percentiles', blurb: 'How players compare at their position' },
  { id: 'change', title: "What's changing", blurb: 'How recent trends are flagged' },
  { id: 'epa', title: 'What is EPA?', blurb: 'The core efficiency stat, with benchmarks' },
  { id: 'proe', title: 'Pass rate over expected', blurb: 'Measuring play-calling style' },
]

function N({ n }: { n: number }) { return <span className="callout">{n}</span> }

const BODY: Record<string, ReactNode> = {
  colors: (
    <>
      <ul className="explain">
        <li><span className="rk good sm">4th</span><span><b>Blue = good news for the team or player on screen.</b> Their own unit ranks 1st–10th or percentile 60+, <b>or an opponent unit ranks 23rd–32nd</b> (a soft spot).</span></li>
        <li><span className="rk bad sm">27th</span><span><b>Orange = bad news for them.</b> Their own unit ranks 23rd–32nd or percentile 40 and below, or an opponent unit ranks 1st–10th.</span></li>
        <li><span className="rk mid sm">15th</span><span><b>Grey = middle of the pack</b>, or a <b>role</b> stat (how much a player is used), where more isn't automatically better.</span></li>
        <li><span className="rk sm" style={{ background: 'linear-gradient(90deg, var(--run), var(--pass))', color: '#fff' }}>style</span><span><b>Teal ↔ violet = style</b> (run ↔ pass). Neither is good or bad on its own.</span></li>
      </ul>
      <p className="note">So a 32nd-ranked defense is orange on its own team page and blue next to the offense about to face it: same fact, seen from each side. Teams get <b>ranks</b> out of 32 (1st = best for that side; for a defense, allowing the least). Players get <b>percentiles</b> against qualified players at their position. Garbage time (win probability below 10% or above 90%) is excluded from team stats.</p>
    </>
  ),
  trend: (
    <>
      <div style={{ position: 'relative', background: 'var(--inset)', borderRadius: 12, padding: '14px 10px 8px' }}>
        <svg viewBox="0 0 340 130" style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label="Example trend chart">
          <g fill="var(--role)">{[50, 60, 42, 68, 54, 0, 64, 76, 90, 96, 82, 94].map((h, i) => h ? <rect key={i} x={10 + i * 27} y={120 - h} width="18" height={h} rx="2" /> : null)}</g>
          <line x1="0" x2="340" y1="56" y2="56" stroke="var(--muted)" strokeDasharray="5 4" />
          <path d="M64 70 L91 63 L118 65 L172 58 L199 52 L226 43 L253 33 L280 31 L307 29" fill="none" stroke="var(--text)" strokeWidth="2.5" />
          <text x="153" y="116" fill="var(--faint)" fontSize="9" textAnchor="middle">bye</text>
        </svg>
        <span style={{ position: 'absolute', left: 12, top: 44 }}><N n={1} /></span>
        <span style={{ position: 'absolute', left: '58%', top: 14 }}><N n={2} /></span>
        <span style={{ position: 'absolute', right: 10, top: 52 }}><N n={3} /></span>
      </div>
      <ol className="explain">
        <li><N n={1} /><span><b>Each bar is one game.</b> Single games are noisy, so don't judge on one bar. Tap a bar for that game's number and opponent.</span></li>
        <li><N n={2} /><span><b>The solid line is a 3-game average.</b> It smooths the noise. Its direction is the trend.</span></li>
        <li><N n={3} /><span><b>The dashed line is the season average.</b> A solid line above it means running hot lately.</span></li>
      </ol>
      <p className="note">Bars are one neutral color: good or bad is judged against the league in the percentiles card, not against his own average.</p>
    </>
  ),
  matchup: (
    <>
      <div className="pair" style={{ background: 'var(--inset)', borderRadius: 12, padding: '10px 12px' }}>
        <div className="pv"><span className="rk good">4th</span><span className="num">+0.18</span></div>
        <div><div className="lbl">Pass EPA / dropback</div><div className="bar"><span className="mid" /><span className="fill" style={{ left: '13%', width: '37%', background: 'var(--good)' }} /></div></div>
        <div className="pv"><span className="rk good">27th</span><span className="num">+0.15</span></div>
      </div>
      <ul className="explain">
        <li><span className="dot" /><span><b>Left:</b> the offense's rank and value. <b>Right:</b> the defense's rank and the value it allows. Out of 32; 1st is best for that unit.</span></li>
        <li><span className="dot" /><span><b>Colors are from the offense's point of view.</b> A 27th-ranked defense is blue here because it's good news for the offense.</span></li>
        <li><span className="dot" /><span><b>The bar leans toward the side with the edge</b>: blue when the offense has it, orange when the defense does, grey when it's close. Check the values too: teams bunch together, so a few ranks can be a tiny gap.</span></li>
        <li><span className="dot" /><span><b>Schedule-adjusted</b> ranks (marked "adj.") correct for how good each unit's past opponents were. On by default from Week 6.</span></li>
        <li><span className="dot" /><span><b>Biggest mismatches</b> on This Week rank games by offense EPA/play over average plus the defense's EPA allowed over average, both schedule-adjusted.</span></li>
        <li><span className="dot" /><span><b>It isn't a prediction.</b> It shows where past performance lines up. Check the context card for recent form, schedule strength and injuries.</span></li>
      </ul>
    </>
  ),
  zones: (
    <ul className="explain">
      <li><span className="dot" /><span>Each cell is an area of the field: <b>depth</b> (rows; top = deep) × <b>direction</b> (left, middle, right).</span></li>
      <li><span className="dot" /><span>The big number is a <b>rank among 32 teams in that one area</b> (1st = best), based on EPA per attempt. For a defense, <b>orange = gives up a lot there; blue = shuts it down</b>. For an offense, blue = one of the best at attacking that area.</span></li>
      <li><span className="dot" /><span>Ranks are within each area, because some areas are naturally harder: screens behind the line lose EPA for almost everyone, so a −0.10 there can still rank poorly. Tap a cell for the raw EPA and sample size.</span></li>
      <li><span className="dot" /><span>The small % shows <b>how often the offense throws or runs there</b>. Orange cells with a high share are where a strength meets a weakness.</span></li>
      <li><span className="dot" /><span>Small samples are pulled toward the league average and drawn fainter. <b>Hatched cells have fewer than 15 plays</b> (20 on the pass-rate grid) and get no color: too few to read.</span></li>
      <li><span className="dot" /><span>On matchup screens, colors follow the offense's point of view: <b>blue = a soft spot</b> in the defense.</span></li>
    </ul>
  ),
  percentile: (
    <ul className="explain">
      <li><span className="dot" /><span><b>Percentile 90</b> means better than 90% of qualified players at his position. The line at 50 marks the median.</span></li>
      <li><span className="dot" /><span>To qualify: QB 150 dropbacks, RB 50 carries, WR 25 targets, TE 20 targets. Below that, no percentiles are shown.</span></li>
      <li><span className="dot" /><span>Role stats (target share, snap share) are grey: a big role isn't automatically good play.</span></li>
    </ul>
  ),
  change: (
    <ul className="explain">
      <li><span className="dot" /><span>Compares his <b>last 4 games with the 4 before</b>.</span></li>
      <li><span className="dot" /><span>The <b>± range</b> is about two standard errors: how much the number moves from noise alone. A change is marked <b>notable</b> only if it's bigger than that range.</span></li>
      <li><span className="dot" /><span>The bar is strict on purpose: with hundreds of players, a looser test would flag dozens of changes that are just noise.</span></li>
      <li><span className="dot" /><span>Needs at least 6 games played.</span></li>
    </ul>
  ),
  epa: (
    <>
      <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}><b>EPA (expected points added)</b> measures how much a play changed a team's expected points. A 6-yard gain on 3rd & 5 is worth far more than a 6-yard gain on 3rd & 12, and EPA captures that difference.</p>
      <div style={{ background: 'var(--inset)', borderRadius: 12, padding: '14px 12px' }}>
        <div className="small" style={{ marginBottom: 10 }}>What's a good offense EPA / play?</div>
        <div style={{ height: 14, borderRadius: 7, background: 'linear-gradient(90deg, var(--bad), var(--mid-bg) 50%, var(--good))' }} />
        <div className="num" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text2)', marginTop: 6 }}><span>−0.15</span><span>0.00</span><span>+0.15</span></div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--muted)' }}><span>Bottom 5</span><span>Average</span><span>Top 5</span></div>
      </div>
      <p className="note">EPA comes from nflverse's expected-points model, so it's a modeled stat, not a raw count. It settles down with volume: think 200+ dropbacks for a QB.</p>
    </>
  ),
  proe: (
    <ul className="explain">
      <li><span className="dot" /><span><b>PROE</b> = how much more often a team passes than the nflverse model expects an average team would in the same spot (down, distance, field position, score, time).</span></li>
      <li><span className="dot" /><span>Only close-game plays (win probability 20–80%) count, so teams protecting a big lead don't distort it.</span></li>
      <li><span className="dot" /><span>Violet = passes more than expected; teal = runs more. It's a style, not a grade.</span></li>
    </ul>
  ),
}

export function LearnTopic({ id }: { id: string }) {
  const t = TOPICS.find((x) => x.id === id)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {t && <h3 style={{ margin: 0, fontSize: 16 }}>{t.title}</h3>}
      {BODY[id] ?? <p>No explainer yet.</p>}
    </div>
  )
}
