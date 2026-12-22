import { useMemo, useState } from 'react'
import { pickWeak, reasons, taskPriorities, weakPool } from '../../core/mastery'
import { localDay } from '../../core/dates'
import { sessionOf, unfinished } from '../../core/session'
import type { ViewProps } from '../view'
import './today.css'

const SHOWN = 5

export function WeakView({ data, param, go, start, resume }: ViewProps) {
  const [count, setCount] = useState(10)
  const today = localDay(new Date())
  const { tasks, only, available, waiting } = useMemo(() => {
    const all = taskPriorities(data, today), only = all.find(t => t.task === param), pool = weakPool(data.questions, only?.task)
    const ready = new Set(pool.map(q => q.task)), tasks = only ? [only] : all.filter(t => ready.has(t.task))
    return { tasks, only, available: pool.length, waiting: all.length - tasks.length }
  }, [data.questions, data.history, data.exam, param, today])
  const session = unfinished(data.sessions.weak)
  const done = session?.items.filter(i => i.correct !== undefined).length ?? 0
  const begin = () => start(sessionOf(pickWeak(data, localDay(new Date()), { count, task: only?.task }), 'weak'))

  return (
    <div className="page">
      <h1>Weak spots</h1>
      {session && <section className="resume"><h2>Session in progress</h2>
        <p>{done} of {session.items.length} answered. Your place and any unsent answer are saved.</p>
        <button className="primary" onClick={() => resume('weak')}>Resume session</button></section>}
      {!available ? <>
        <p>{only ? `There are no verified questions on "${only.name}" yet.` : 'There are no verified questions yet.'} Weak spots uses only questions that were checked against a source. More arrive in a later version.</p>
        {only ? <button onClick={() => go('weak')}>Use all topics</button> : <button onClick={() => go('lessons')}>Go to lessons</button>}
      </> : <>
        {only
          ? <><h2>{only.name}</h2><p>This session covers one topic. {reasons(only).join(' ')} Scenario questions stay together, so one may touch another topic.</p>
            <p><button onClick={() => go('weak')}>Use all topics</button></p></>
          : <><h2>Why these topics</h2>
            <p>{tasks.some(t => t.gap !== null)
              ? 'A topic ranks higher when its area is a larger part of the exam, when you miss more of it, and when you have not practiced it for a while. Questions you missed while certain push it up further.'
              : 'You have no answers yet, so topics are ranked by how much of the exam they cover. After your first answers, the order follows your results.'}</p>
            <ol className="topics">{tasks.slice(0, SHOWN).map(t => <li key={t.task}><b>{t.name}</b><br />{reasons(t).join(' ')}</li>)}</ol>
            {tasks.length > SHOWN && <p>The other {tasks.length - SHOWN} topics can also come up, but less often.</p>}
            {waiting > 0 && <p className="soft">{waiting} {waiting === 1 ? 'topic has' : 'topics have'} no verified questions yet, so {waiting === 1 ? 'it is' : 'they are'} not included.</p>}</>}
        <p><label htmlFor="weak-count">Number of questions </label>
          <select id="weak-count" value={count} onChange={e => setCount(Number(e.target.value))}>{[5, 10, 20, 40].map(n => <option key={n}>{n}</option>)}</select></p>
        <p role="status">{available < count ? `Only ${available} verified ${available === 1 ? 'question is' : 'questions are'} ready${only ? ' for this topic' : ''}, so the session will be shorter. More arrive in a later version.` : ''}</p>
        <p className="soft">New questions and ones you missed come first. A question you got right in the last 2 days comes back only when nothing else is left.</p>
        <button className={session ? '' : 'primary'} onClick={begin}>{session ? 'Start new and discard saved session' : 'Start session'}</button>
      </>}
    </div>
  )
}
