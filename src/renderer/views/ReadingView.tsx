import { READING, topicProgress, topicSet } from '../../core/topics'
import { sessionOf, unfinished } from '../../core/session'
import type { ReadingTopic } from '../../core/types'
import type { ViewProps } from '../view'
import './reading.css'

export function ReadingView({ data, start, resume }: ViewProps) {
  const session = unfinished(data.sessions.reading), done = session?.items.filter(i => i.correct !== undefined).length ?? 0
  const begin = (topics: ReadingTopic[], count: number) => start(sessionOf(topicSet(data.questions, data.history, topics, count), 'reading'))
  const rows = READING.map(([id, name, about]) => ({ id, name, about, ...topicProgress(data.questions, data.history, id) })).filter(r => r.total > 0)
  return <div className="page reading">
    <h1>Plan Reading</h1>
    <p>Every question here depends on a drawing. New ones and ones you missed come first, from easier to harder.</p>
    {session && <section className="resume"><h2>Session in progress</h2><p>{done} of {session.items.length} answered. Your place and any unsent answer are saved.</p>
      <button className="primary" onClick={() => resume('reading')}>Resume session</button></section>}
    <section className={session ? '' : 'resume'}><h2>A mix of all {rows.length}</h2><p>Ten questions, some from each kind of drawing.</p>
      <button className={session ? '' : 'primary'} onClick={() => begin(rows.map(r => r.id), 10)}>{session ? 'Start a mix and discard saved session' : 'Start a mix'}</button></section>
    <h2>One kind at a time</h2>
    <ul className="kinds">{rows.map(r => <li key={r.id}><div><h3>{r.name}</h3><p>{r.about}.</p><p className="soft">{r.tried ? `${r.right} of ${r.total} right when last answered${r.tried < r.total ? `, ${r.total - r.tried} still new` : ''}` : `${r.total} questions, all new`}</p></div>
      <button aria-label={`Practice ${r.name.toLowerCase()}${session ? ' and discard saved session' : ''}`} onClick={() => begin([r.id], 6)}>Practice {r.name.toLowerCase()}</button></li>)}</ul>
    {session && <p className="soft">Starting a new set discards the saved session. Answers you already gave are kept.</p>}
  </div>
}
