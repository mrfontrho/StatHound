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
  { id: 'statlines', title: 'Stat lines, combos and splits', blurb: 'Any box-score stat, game by game, by half or quarter' },
  { id: 'field', title: 'Pass, target and run maps', blurb: 'Where a player’s plays went, and how they turned out' },
]

export const NBA_TOPICS: { id: string; title: string; blurb: string }[] = [
  { id: 'nba-ratings', title: 'Ratings and possessions', blurb: 'Offensive, defensive and net rating' },
  { id: 'nba-factors', title: 'The four factors', blurb: 'Shooting, turnovers, rebounding, free throws' },
  { id: 'nba-court', title: 'Shot zones', blurb: 'Where shots come from and what they are worth' },
  { id: 'nba-usage', title: 'Usage and true shooting', blurb: 'How much a player carries, and how efficiently' },
  { id: 'nba-rest', title: 'Rest and back-to-backs', blurb: 'Schedule context for a game' },
  { id: 'nba-combos', title: 'Stat lines and combos (PRA, PR, PA, RA)', blurb: 'Any box-score stat, game by game' },
]

function N({ n }: { n: number }) { return <span className="callout">{n}</span> }

const BODY: Record<string, ReactNode> = {
  colors: (
    <>
      <ul className="explain">
        <li><span className="rk good strong sm">4th</span><span><b>Blue = good news for the team or player on screen.</b> Their own unit ranks 1st–10th or percentile 60+, <b>or an opponent unit ranks 23rd–32nd</b> (a soft spot).</span></li>
        <li><span className="rk bad strong sm">30th</span><span><b>Orange = bad news for them.</b> Their own unit ranks 23rd–32nd or percentile 40 and below, or an opponent unit ranks 1st–10th.</span></li>
        <li><span className="rk mid sm">15th</span><span><b>Grey = middle of the pack</b>, or a <b>role</b> stat (how much a player is used), where more isn't automatically better.</span></li>
        <li><span className="rk good sm">8th</span><span><b>Filled chip = an extreme</b> (within 5 of either end). Plain colored text = the rest of the top or bottom third. Tables color only the top and bottom 5, so the outliers stand out.</span></li>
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
        <div className="lbl">Pass EPA / dropback<span className="num">+0.18 v +0.15</span></div>
        <div className="bar"><span className="mid" /><span className="fill" style={{ left: '13%', width: '37%', background: 'var(--good)' }} /></div>
        <div className="rr num"><span style={{ color: 'var(--good)' }}>4</span><span className="vs">v</span><span style={{ color: 'var(--good)' }}>27</span></div>
      </div>
      <ul className="explain">
        <li><span className="dot" /><span><b>Under the label:</b> the offense's value v the value the defense allows. <b>Right:</b> offense rank v defense rank, out of 32 (1st = best for that unit). Only the side that creates the edge is colored.</span></li>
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
      <li><span className="dot" /><span>Each cell is an area of the field: <b>depth</b> (rows; top = deep) × <b>direction</b> (left, middle, right). Throws of 20+ yards are rare, so that top row is one cell for all directions.</span></li>
      <li><span className="dot" /><span>The big number is a <b>rank among 32 teams in that one area</b> (1st = best), based on EPA per attempt. For a defense, <b>orange = gives up a lot there; blue = shuts it down</b>. For an offense, blue = one of the best at attacking that area.</span></li>
      <li><span className="dot" /><span>Ranks are within each area, because some areas are naturally harder: screens behind the line lose EPA for almost everyone, so a −0.10 there can still rank poorly. Tap a cell for the raw EPA and sample size.</span></li>
      <li><span className="dot" /><span>The thin bar along the bottom of a cell shows <b>how often the offense throws or runs there</b> (full width = a quarter of its attempts or more). A long bar in a blue cell is where a strength meets a weakness.</span></li>
      <li><span className="dot" /><span>Small samples are pulled toward the league average and drawn fainter. <b>Hatched cells (shown as —) have fewer than 15 plays</b> (20 on the pass-rate grid) and get no color: too few to read.</span></li>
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

Object.assign(BODY, {
  'nba-ratings': (
    <ul className="explain">
      <li><span className="dot" /><span><b>A possession</b> ends with a made shot, a defensive rebound, a turnover or the end of a period. Teams have about 98–100 per game, so per-possession stats remove pace.</span></li>
      <li><span className="dot" /><span><b>Offensive rating</b> = points scored per 100 possessions. <b>Defensive rating</b> = points allowed per 100 (lower is better). <b>Net rating</b> = the difference.</span></li>
      <li><span className="dot" /><span>Net +5 is a strong team and +10 is elite. In the standings, about 3 points of net rating is worth roughly 8 wins over a full season.</span></li>
      <li><span className="dot" /><span><b>Schedule-adjusted</b> ratings account for who each team has played: a +6 against tough opponents counts more than +6 against weak ones.</span></li>
      <li><span className="dot" /><span><b>Garbage time</b> is excluded from team stats, because blowout minutes with bench players distort team strength. It starts in the 4th quarter or OT when the margin reaches 25+ with 9+ minutes left, 20+ with 6–9, 15+ with 3–6, or 10+ under 3, and stays on for the rest of the game. Player stats use all minutes.</span></li>
      <li><span className="dot" /><span><b>Offense vs this defense</b> on a game = the offense's schedule-adjusted rating vs league + the defense's + home court (measured from this season's games). The <b>band</b> around the dot is ± two standard errors: single games swing about 13 pts/100, so with 20–25 games played most edges are within noise. It describes the two units this season; it is not a forecast. When no band clears zero, the screen says so instead of picking a winner.</span></li>
    </ul>
  ),
  'nba-factors': (
    <ul className="explain">
      <li><span className="dot" /><span>Dean Oliver's <b>four factors</b> explain most of why teams win: <b>shooting</b> (effective FG%), <b>turnovers</b> (per possession), <b>offensive rebounding</b> (share of own misses grabbed) and <b>free throws</b> (attempts per shot).</span></li>
      <li><span className="dot" /><span>Shooting matters most, then turnovers, then rebounding, then free throws.</span></li>
      <li><span className="dot" /><span>Every factor has a defensive mirror: opponents' eFG%, turnovers forced, opponents' offensive rebounds, opponents' free-throw rate.</span></li>
      <li><span className="dot" /><span>On a game screen each row puts an offense's factor next to the same factor for the defense it faces. Colors follow the offense's point of view.</span></li>
    </ul>
  ),
  statlines: (
    <ul className="explain">
      <li><span className="dot" /><span>Pick any box-score stat (yards, catches, targets, attempts, TDs, interceptions, sacks), a <b>combo</b> (e.g. rushing + receiving yards, pass + rush yards, carries + targets) or a <b>rate</b> (yards per carry or target, catch rate, completion %, aDOT, EPA per play, target, air-yards, rush and snap share).</span></li>
      <li><span className="dot" /><span><b>Part</b> narrows everything to a half or a quarter, built from the play-by-play. The 2nd half includes overtime; Q4 does not. Snap share is whole-game only (snap counts aren't split by quarter). Target and rush share in a quarter are shares of the team's targets or carries in that quarter.</span></li>
      <li><span className="dot" /><span>Rates are <b>totals over the games</b> (all his yards ÷ all his carries), not an average of game rates, so one 2-carry game can't swing them. On the bar chart, a game with too few plays for its rate to mean much (under 5 carries, 3 targets or 10 attempts) is a short grey stub and isn't counted in the "of last 8" count or the high and low.</span></li>
      <li><span className="dot" /><span>Season, last 8 and last 4 are per-game averages over the games he played. Byes and missed games leave a gap on the chart and aren't averaged in. The fourth tile is the <b>median</b> for counts, or the high and low game for rates.</span></li>
      <li><span className="dot" /><span>Pick a number with − and +, type one, or tap a row of the <b>ladder</b> (two steps either side, with last 4, last 8 and season hit counts). Count lines always sit on a half (typing 6 gives 5.5, the same test as "6 or more"), so a game can't tie them; yards move in 5s. For rates, a game exactly on the number counts as reaching it. <b>Filled bars are at or above it</b>, outlined bars fell short. Under the hit count, the <b>streak</b> says how many games in a row went the same way. It's a record of past games, not a forecast.</span></li>
      <li><span className="dot" /><span><b>Median</b> is the middle game: one 195-yard game moves the average a lot and the median hardly at all.</span></li>
      <li><span className="dot" /><span><b>Filters</b> (home/away, vs next opponent, vs top-10, middle or bottom-10 defenses by current rank, no partial games) narrow every number and the ladder to matching games; other games turn into dashed outlines on the chart. Your number never moves when you change a filter. The number on each chip is how many games match it with your other filters on. Defense tiers use current pass-defense ranks for catch and throw stats and run-defense ranks for run stats. "Small sample" appears under 8 games, and the Last 8 and Last 4 columns drop out when the filter leaves fewer games than that.</span></li>
      <li><span className="dot" /><span>The grey <b>strip</b> under the bars is his snap share that game. A <b>hatched</b> bar is a partial game: under 60% of his usual snap share (an injury exit, a benching, a blowout). <b>No partial games</b> is a look-back filter and is off by default: you only know a game was partial afterwards, and books grade every game he played, so hit rates with it on assume a normal role.</span></li>
      <li><span className="dot" /><span>Bars are grey on purpose: volume isn't a grade. EPA and CPOE bars can go below zero; the thin line marks zero. Tap a bar for that game's full line.</span></li>
      <li><span className="dot" /><span>Counts are graded like official box scores, which is how sportsbooks grade: scrambles and kneel-downs are carries, spikes are incomplete attempts, passing yards are gross (sack yardage isn't taken off) and two-point tries don't count. They match the official weekly stats in over 99% of games; laterals are the main difference. EPA per carry, EPA per dropback, rush share and aDOT leave kneel-downs and spikes out.</span></li>
    </ul>
  ),
  field: (
    <ul className="explain">
      <li><span className="dot" /><span><b>Pass and target maps</b>: each throw sits in the direction it went (left, middle, right, as charted from the offense's view) and as high as its <b>air yards</b>, how far past the line of scrimmage the ball was caught or should have been. It's where the ball went, not yards after the catch.</span></li>
      <li><span className="dot" /><span><b>Blue dot = complete</b> (or caught), <b>orange × = incomplete</b>, <b>orange square = interception</b>, blue ring = touchdown. The shaded band is 20+ air yards (deep). Dots are spread a little within their lane so stacked plays stay visible; the sideways spot inside a lane means nothing.</span></li>
      <li><span className="dot" /><span><b>Run maps</b>: each carry sits in the gap it was charted to (end, tackle, guard or middle, left to right) and as high as the yards gained. <b>Blue = a successful run</b>: positive EPA, so it left the offense better off than before the snap (a 3-yard run on 3rd and 2 counts, on 3rd and 8 it doesn't). Runs past 30 yards sit at the top edge.</span></li>
      <li><span className="dot" /><span>The boxes under the map count plays in each lane and the share that were complete or successful; the thin bar is that lane's share of his plays. Lanes and gaps are charted by scorers, so treat close calls (guard vs tackle) loosely.</span></li>
      <li><span className="dot" /><span>Filter by recent games and by half or quarter. Plays charted with no direction (mostly throwaways) are left out; the line under the summary says how many. For QBs, <b>designed runs and scrambles</b> are separate maps: a scramble is a broken pass play, not a called run, so mixing them would blur the gap numbers. The map's height follows his plays, so a short-area receiver gets a shorter field; the yard scale is the same on every map.</span></li>
    </ul>
  ),
  'nba-combos': (
    <ul className="explain">
      <li><span className="dot" /><span>Pick any box-score stat (points, rebounds, assists, threes, steals, blocks, turnovers, minutes, makes and attempts), a combo, or a rate (TS%, FG%, 3P%, FT%, usage, per-36).</span></li>
      <li><span className="dot" /><span><b>Part</b> narrows everything to a half or a quarter, built from the play-by-play (minutes from substitutions). The 2nd half includes overtime; Q4 does not. Usage is whole-game only.</span></li>
      <li><span className="dot" /><span>Rates are <b>totals over the games</b> (e.g. all his makes ÷ all his attempts), not an average of game percentages, so one 1-for-1 night can't swing them.</span></li>
      <li><span className="dot" /><span><b>PRA</b> = points + rebounds + assists in a game. <b>PR</b> = points + rebounds, <b>PA</b> = points + assists, <b>RA</b> = rebounds + assists, <b>STL+BLK</b> = steals + blocks.</span></li>
      <li><span className="dot" /><span>Season, last 10 and last 5 are per-game averages over every game he played. The fourth tile is the <b>median</b> for counts, or the high and low game for rates.</span></li>
      <li><span className="dot" /><span>Pick a number with − and +, type one, or tap a row of the <b>ladder</b> (last 5, last 10 and season hit counts two steps either side). Count lines sit on a half, so a game can't tie them. <b>Filled bars are at or above it</b>, outlined bars fell short, and the <b>streak</b> says how many games in a row went the same way. <b>Median</b> is the middle game, which one big night barely moves. It's a record of past games, not a forecast.</span></li>
      <li><span className="dot" /><span><b>Filters</b> (home/away, vs next opponent, vs top-10, middle or bottom-10 defenses by current defensive rating, back-to-back or days of rest for his team, no partial games) narrow every number to matching games (the number never moves on its own); the chip shows how many match with your other filters on. The grey <b>strip</b> is his minutes, and a <b>hatched</b> bar is a partial game (under 60% of his usual minutes). <b>No partial games</b> is a look-back filter, off by default: books grade every game he played, so hit rates with it on assume a normal role. Overtime games say (OT) when tapped: OT counts in game totals and the 2nd half, never in Q4.</span></li>
      <li><span className="dot" /><span>The bars are grey on purpose: a big total is volume, not a grade (turnovers too: high-usage players have more). Check minutes in the footer: a jump in minutes usually explains a jump in totals.</span></li>
    </ul>
  ),
  'nba-court': (
    <ul className="explain">
      <li><span className="dot" /><span><b>Shot chart</b>: every field-goal attempt where it was taken, rim at the top. <b>Blue dots are makes, orange × are misses.</b> Filter by games, half or quarter, and 2s or 3s. Locations are recorded to the nearest foot, so repeated spots are spread slightly. Missed end-of-quarter heaves are left out, as in the official box score.</span></li>
      <li><span className="dot" /><span>Shots fall into five zones: <b>at the rim</b> (within 4 ft), <b>short mid-range</b> (5–13 ft), <b>long mid-range</b> (14 ft to the arc), <b>corner 3</b> and <b>above-break 3</b>.</span></li>
      <li><span className="dot" /><span><b>Bar length</b> = how often the team or player shoots from that zone. The thin tick is the league's share, so you can see what's unusual.</span></li>
      <li><span className="dot" /><span><b>Number and color</b> = <b>points per shot</b> there vs league (a made 3 is worth 3). Blue = better for whoever the chart is about; grey = within ±0.03 of league.</span></li>
      <li><span className="dot" /><span>A defense's points per shot allowed in a zone is mostly luck over a few hundred shots, so it's pulled strongly toward league (300 shots of league average added for 2s, 750 for 3s). The <b>shot mix a defense allows</b> is steadier, which is what "shot quality allowed" measures.</span></li>
      <li><span className="dot" /><span><b>Soft-zone gap</b> (featured players) = the opponent's shrunk points per shot allowed minus league, weighted by the player's own shot mix, in points per 100 of his shots.</span></li>
      <li><span className="dot" /><span>The thin tick on each bar is the league's share for that zone. Dashed bars have fewer than 15 shots. Tap a row for FG%, counts and rank.</span></li>
    </ul>
  ),
  'nba-usage': (
    <ul className="explain">
      <li><span className="dot" /><span><b>Usage rate</b> = the share of his team's possessions that end with his shot, free throws or turnover while he's on the floor. 20% is average; 30%+ is a lead option. It's a role stat (grey), not a grade.</span></li>
      <li><span className="dot" /><span><b>True shooting %</b> = points per shooting attempt, counting threes and free throws. The ⓘ on each metric shows this season's median.</span></li>
      <li><span className="dot" /><span>High usage usually lowers efficiency, so a player who keeps a high TS% at high usage is rare.</span></li>
      <li><span className="dot" /><span>Rebound, assist, steal and block rates are estimates from game totals and his minutes, not from lineup data.</span></li>
    </ul>
  ),
  'nba-rest': (
    <ul className="explain">
      <li><span className="dot" /><span><b>Back-to-back (B2B)</b> = the second of games on consecutive nights. Teams tend to play a bit worse on the second night, and stars sometimes sit.</span></li>
      <li><span className="dot" /><span><b>Days of rest</b> counts full days off between games.</span></li>
      <li><span className="dot" /><span>The free data has no injury report. <b>Recently out</b> lists regulars (15+ min/game) missing from their team's latest box scores; it can't say why or whether they'll return.</span></li>
    </ul>
  ),
})

export function LearnTopic({ id }: { id: string }) {
  const t = [...TOPICS, ...NBA_TOPICS].find((x) => x.id === id)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {t && <h3 style={{ margin: 0, fontSize: 16 }}>{t.title}</h3>}
      {BODY[id] ?? <p>No explainer yet.</p>}
    </div>
  )
}
