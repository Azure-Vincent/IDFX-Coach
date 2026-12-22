import { useEffect, useRef, useState } from 'react'
import { showDay } from '../../core/cards'
import { localDay } from '../../core/dates'
import { CAUSES, clearedMistakes, DAYS_TO_CLEAR, openMistakes, retest } from '../../core/mistakes'
import { sessionOf } from '../../core/session'
import type { AreaId, Cause } from '../../core/types'
import type { ViewProps } from '../view'
import './mistakes.css'

type CauseFilter = Cause | 'all' | 'none'

export function MistakesView({ data, go, start, resume, onHistory }: ViewProps) {
  const [cause, setCause] = useState<CauseFilter>('all')
  const [area, setArea] = useState<AreaId | ''>('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const list = useRef<HTMLElement>(null), refocus = useRef<number | null>(null)
  const today = localDay(new Date())
  const open = openMistakes(data.questions, data.history, today), cleared = clearedMistakes(data.questions, data.history, today)
  const inArea = open.filter(m => !area || m.question.area === area)
  const fits = (c: CauseFilter) => inArea.filter(m => c === 'all' || (m.cause ?? 'none') === c)
  const rows = fits(cause), due = retest(rows)
  const session = data.sessions.mistakes, done = session?.items.filter(i => i.correct !== undefined).length ?? 0
  const saved = session && done < session.items.length ? session : undefined
  const areaName = (id: AreaId) => data.exam.areas.find(a => a.id === id)?.name

  // Changing a cause can filter its own row out. Focus then goes to the row that took its place.
  useEffect(() => {
    if (refocus.current === null) return
    const selects = list.current?.querySelectorAll('select')
    if (document.activeElement === document.body) (selects?.[Math.min(refocus.current, selects.length - 1)] ?? list.current?.querySelector('h2'))?.focus()
    refocus.current = null
  }, [data.history])

  const change = async (id: string, row: number, to: Cause | '') => {
    setMessage(''); setError('')
    try {
      const h = await window.idfx.setCause(id, to || null)
      refocus.current = row; onHistory(h); setMessage('Cause saved.')
    } catch { setError('The cause was not saved. Another program may be using the progress file. Choose it again in a moment.') }
  }

  const history = cleared.length > 0 && <details className="cleared"><summary>Cleared questions ({cleared.length})</summary>
    <ul>{cleared.map(m => <li key={m.question.id}><p className="missed">{m.question.stem}</p><p className="soft">{areaName(m.question.area)}. Last missed {showDay(m.wrongOn, today)}, cleared {showDay(m.clearedOn, today)}.</p></li>)}</ul></details>

  if (!open.length) return <div className="page mistakes"><h1>Mistakes</h1>
    <p>{cleared.length ? 'You have no open mistakes. Every question you missed has cleared.' : 'You have no mistakes yet. When you miss a verified question, it is kept here until you get it right on three different days.'}</p>
    {saved && <p><button className="primary" onClick={() => resume('mistakes')}>Resume session</button></p>}
    <p><button className={saved ? '' : 'primary'} onClick={() => go('practice')}>Go to practice</button></p>{history}</div>

  const filters: [CauseFilter, string][] = [['all', 'All'], ...CAUSES, ['none', 'Not set']]
  return <div className="page mistakes">
    <h1>Mistakes</h1>
    <p>A question clears after right answers on {DAYS_TO_CLEAR} different days. A wrong answer starts the count again.</p>
    {saved && <section className="resume"><h2>Re-test in progress</h2>
      <p>{done} of {saved.items.length} answered. Your place and any unsent answer are saved.</p>
      <button className="primary" onClick={() => resume('mistakes')}>Resume session</button></section>}

    <p><label htmlFor="mistake-area">Content area </label>
      <select id="mistake-area" value={area} onChange={e => setArea(e.target.value as AreaId | '')}>
        <option value="">All areas</option>{data.exam.areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></p>
    <fieldset className="chips"><legend>Cause, with the number of open mistakes</legend>
      {filters.map(([id, label]) => <label key={id}><input type="radio" name="cause-filter" checked={cause === id} onChange={() => setCause(id)} /><span>{label} <b>{fits(id).length}</b></span></label>)}</fieldset>

    <p role="status">{due.length ? `${due.length} of the ${rows.length} shown ${due.length === 1 ? 'is' : 'are'} due for a re-test today.` : rows.length ? 'None of these are due today. A re-test counts from the day after your last answer.' : 'No open mistakes match. Choose another cause or area.'}</p>
    <button className={saved ? '' : 'primary'} disabled={!due.length} onClick={() => start(sessionOf(due, 'mistakes'))}>{saved ? 'Re-test due questions and discard saved session' : 'Re-test due questions'}</button>

    <section ref={list} className="log"><h2 tabIndex={-1}>Open mistakes</h2>
      <p role="status" className="sr">{message}</p>
      {error && <p role="alert" className="bad">{error}</p>}
      <ul>{rows.map((m, i) => <li key={m.question.id}>
        <div>
          <p className="missed" id={`stem-${m.question.id}`}>{m.question.stem}</p>
          <p className="soft">{areaName(m.question.area)}. Missed {showDay(m.wrongOn, today)}{m.confident && <>, <b className="bad">and you were certain</b></>}.</p>
          <p className="soft">Right on {m.rightDays} of {DAYS_TO_CLEAR} days. {m.due ? <b>Due for a re-test now.</b> : `Next re-test ${showDay(m.dueOn, today)}.`}</p>
        </div>
        <p><label htmlFor={`cause-${m.question.id}`}>Cause</label>
          <select id={`cause-${m.question.id}`} aria-describedby={`stem-${m.question.id}`} value={m.cause ?? ''} onChange={e => void change(m.question.id, i, e.target.value as Cause | '')}>
            <option value="">Not set</option>{CAUSES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></p>
      </li>)}</ul></section>
    {history}
  </div>
}
