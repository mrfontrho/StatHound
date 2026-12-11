import { LearnTopic, TOPICS } from '../learn'
import { href, useData } from '../lib'
import type { Meta } from '../types'
import { Header } from '../ui'

export default function LearnPage({ topic }: { topic?: string }) {
  const { data: meta } = useData<Meta>('meta.json')
  if (topic && topic !== 'glossary') {
    return (
      <>
        <Header title="How to read" />
        <main><section className="card"><LearnTopic id={topic} /></section>
          <a className="link" href={href('learn')}>← All topics</a></main>
      </>
    )
  }
  if (topic === 'glossary') {
    return (
      <>
        <Header title="Glossary" sub="Every stat in the app" />
        <main>
          {meta?.metrics.map((m) => (
            <section key={m.id} className="card" style={{ padding: '12px 14px' }}>
              <h2 style={{ fontSize: 15 }}>{m.label}</h2>
              <p className="cap" style={{ marginTop: 4 }}>{m.definition}</p>
              {m.benchmark && <p className="small" style={{ marginTop: 4 }}>{m.benchmark}</p>}
            </section>
          ))}
        </main>
      </>
    )
  }
  return (
    <>
      <Header back={false} />
      <main>
        <h1 style={{ fontSize: 22, margin: '4px 0 4px' }}>Learn</h1>
        <p className="cap" style={{ marginBottom: 12 }}>Short guides to every chart. You can also tap ⓘ on any card.</p>
        <div className="card" style={{ padding: '4px 14px' }}>
          {TOPICS.map((t) => (
            <a key={t.id} className="list-link" href={href('learn', t.id)}>
              <div className="grow"><div style={{ fontWeight: 600 }}>{t.title}</div><div className="small">{t.blurb}</div></div>
              <span className="chev">›</span>
            </a>
          ))}
          <a className="list-link" href={href('learn', 'glossary')}>
            <div className="grow"><div style={{ fontWeight: 600 }}>Glossary</div><div className="small">Definitions and benchmarks for every stat</div></div>
            <span className="chev">›</span>
          </a>
        </div>
        <section className="card">
          <h2>About the data</h2>
          <ul className="explain" style={{ marginTop: 6 }}>
            <li><span className="dot" /><span>Play-by-play, schedules, snaps, rosters and injuries come from the free, open nflverse project and update once a day.</span></li>
            <li><span className="dot" /><span>Regular season only. Garbage time (win probability under 10% or over 90%) is left out of efficiency stats.</span></li>
            <li><span className="dot" /><span>Nothing here is a prediction. It describes what has happened and puts it next to the opponent.</span></li>
          </ul>
        </section>
      </main>
    </>
  )
}
