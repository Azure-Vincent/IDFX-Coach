import { useMemo, useState } from 'react'
import { pickWeak, reasons, taskPriorities, weakPool, type TaskPriority } from '../../core/mastery'
import { localDay } from '../../core/dates'
import { sessionOf, unfinished } from '../../core/session'
import type { ViewProps } from '../view'
import './weak.css'

const SHOWN = 5, COUNTS = [5, 10, 20, 40]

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

  const row = (t: TaskPriority) => {
    const why = reasons(t), weight = why.pop()
    return <li key={t.task}><div><button className="link" onClick={() => go('weak', t.task)}>{t.name}</button><span className="soft">{weight}</span></div><p>{why.join(' ')}</p></li>
  }

  return (
    <div className="page weak">
      <h1>Weak spots</h1>
      {session && <section className="resume"><h2>Session in progress</h2>
        <p>{done} of {session.items.length} answered. Your place and any unsent answer are saved.</p>
        <button className="primary" onClick={() => resume('weak')}>Resume session</button></section>}
      {!available ? <>
        <p>{only ? `There are no verified questions on "${only.name}" yet.` : 'There are no verified questions yet.'} Weak spots uses only questions that were checked against a source. More arrive in a later version.</p>
        {only ? <button onClick={() => go('weak')}>Use all topics</button> : <button onClick={() => go('lessons')}>Go to lessons</button>}
      </> : <>
        <section className={session ? 'new' : 'resume'}>
          <h2>{only ? only.name : 'New session'}</h2>
          {only && <p>{reasons(only).join(' ')}</p>}
          <p role="status">{available < count ? `Only ${available} verified ${available === 1 ? 'question is' : 'questions are'} ready, so the session will be shorter.` : `${available} verified questions are ready.`}</p>
          <div className="actions">
            <button className={session ? '' : 'primary'} onClick={begin}>{session ? 'Start new and discard saved session' : 'Start session'}</button>
            <span className="count"><label htmlFor="weak-count">Number of questions</label>
              <select id="weak-count" value={count} onChange={e => setCount(Number(e.target.value))}>{COUNTS.map(n => <option key={n}>{n}</option>)}</select></span>
          </div>
          <p className="soft">{only && 'This session covers one topic. Scenario questions stay together, so one may touch another topic. '}New questions and ones you missed come first. A question you got right in the last 2 days comes back only when nothing else is left.{available < Math.max(...COUNTS) && ' More questions arrive in a later version.'}</p>
        </section>
        {only ? <button onClick={() => go('weak')}>Use all topics</button> : <section>
          <h2>Why these topics</h2>
          <p>{tasks.some(t => t.gap !== null)
            ? 'A topic ranks higher when its area is a larger part of the exam, when you miss more of it, and when you have not practiced it for a while. Questions you missed while certain push it up further.'
            : 'You have no answers yet, so topics are ranked by how much of the exam they cover. After your first answers, the order follows your results.'} Choose a topic to practice only that one.</p>
          <ol className="topics">{tasks.slice(0, SHOWN).map(row)}</ol>
          {tasks.length > SHOWN && <><p>The other {tasks.length - SHOWN} topics can also come up, but less often.</p>
            <details><summary>Show the other topics</summary><ol className="topics" start={SHOWN + 1}>{tasks.slice(SHOWN).map(row)}</ol></details></>}
          {waiting > 0 && <p className="soft">{waiting} {waiting === 1 ? 'topic has' : 'topics have'} no verified questions yet, so {waiting === 1 ? 'it is' : 'they are'} not included.</p>}
        </section>}
      </>}
    </div>
  )
}
