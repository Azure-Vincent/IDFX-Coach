import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { showDay } from '../../core/cards'
import { localDay } from '../../core/dates'
import { CAUSES, clearedMistakes, DAYS_TO_CLEAR, openMistakes, retest, type Mistake } from '../../core/mistakes'
import { sessionOf } from '../../core/session'
import type { AreaId, Cause } from '../../core/types'
import type { ViewProps } from '../view'
import './mistakes.css'

type CauseFilter = Cause | 'all' | 'none'

export function MistakesView({ data, go, start, resume, onHistory }: ViewProps) {
  const [cause, setCause] = useState<CauseFilter>('all')
  const [area, setArea] = useState<AreaId | ''>('')
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState('')
  const list = useRef<HTMLElement>(null), refocus = useRef<number | null>(null)
  const today = localDay(new Date())
  const open = openMistakes(data.questions, data.history, today), cleared = clearedMistakes(data.questions, data.history, today)
  const inArea = open.filter(m => !area || m.question.area === area)
  const fits = (c: CauseFilter) => inArea.filter(m => c === 'all' || (m.cause ?? 'none') === c)
  const rows = fits(cause), due = retest(rows)
  const session = data.sessions.mistakes, done = session?.items.filter(i => i.correct !== undefined).length ?? 0
  const saved = session && done < session.items.length ? session : undefined
  // What is due comes first, then what is waiting, by the day it is waiting for.
  const waiting = rows.filter(m => !m.due), days = [...new Set(waiting.map(m => m.dueOn))].sort()
  const groups: [string, Mistake[]][] = [['Ready to re-test', rows.filter(m => m.due)], ...days.map((d): [string, Mistake[]] => [`Waiting until ${showDay(d, today)}`, waiting.filter(m => m.dueOn === d)])]
  const shown = groups.flatMap(([, g]) => g)
  const areaName = (id: AreaId) => data.exam.areas.find(a => a.id === id)?.name

  // Changing a cause can filter its own row out. Focus then goes to the row that took its place.
  useEffect(() => {
    if (refocus.current === null) return
    const selects = list.current?.querySelectorAll<HTMLElement>('li select')
    if (document.activeElement === document.body) (selects?.[Math.min(refocus.current, selects.length - 1)] ?? list.current?.querySelector('h2'))?.focus()
    refocus.current = null
  }, [data.history])

  const change = async (id: string, row: number, to: Cause | '') => {
    setMessage(''); setFailed('')
    try {
      const h = await window.idfx.setCause(id, to || null)
      refocus.current = row; onHistory(h); setMessage('Cause saved.')
    } catch { setFailed(id) }
  }

  const history = cleared.length > 0 && <details className="cleared"><summary>Cleared questions ({cleared.length})</summary>
    <ul>{cleared.map(m => <li key={m.question.id}><p className="missed">{m.question.stem}</p><p className="soft">{areaName(m.question.area)}. Last missed {showDay(m.wrongOn, today)}, cleared {showDay(m.clearedOn, today)}.</p></li>)}</ul></details>

  if (!open.length) return <div className="page mistakes"><h1>Mistakes</h1>
    <p>{cleared.length ? 'You have no open mistakes. Every question you missed has cleared.' : 'You have no mistakes yet. When you miss a verified question, it is kept here until you get it right on three different days.'}</p>
    <p className="actions">{saved && <button className="primary" onClick={() => resume('mistakes')}>Resume session</button>}
      <button className={saved ? '' : 'primary'} onClick={() => go('practice')}>Go to practice</button></p>{history}</div>

  const filters: [CauseFilter, string][] = [['all', 'All'], ...CAUSES, ['none', 'Not set']]
  const only = [area && areaName(area), cause !== 'all' && `cause: ${filters.find(f => f[0] === cause)![1].toLowerCase()}`].filter(Boolean).join(', ')
  const wait = days.map(d => `${waiting.filter(m => m.dueOn === d).length} waiting until ${showDay(d, today)}`).join(', ')
  return <div className="page mistakes">
    <h1>Mistakes</h1>
    <p>A question clears after right answers on {DAYS_TO_CLEAR} different days. A wrong answer starts the count again.{cleared.length > 0 && ` ${cleared.length} cleared so far.`}</p>
    <section className="resume" aria-label="Re-test">
      {saved && <div className="saved"><h2>Re-test in progress</h2>
        <p>{done} of {saved.items.length} answered. Your place and any unsent answer are saved.</p>
        <button className="primary" onClick={() => resume('mistakes')}>Resume session</button></div>}
      <div role="status" className="now"><p className="big">{due.length ? `${due.length} ready to re-test now` : 'Nothing to re-test now'}</p>
        <p>{!rows.length ? 'No open mistakes match. Choose another cause or area.'
          : due.length ? wait ? `${rows.length} open, ${wait}.` : 'No open mistakes are waiting.' : 'None of these are due today. A re-test counts from the next day.'}
          <span className="soft">{only ? `Showing only ${only}.` : 'Showing every area and cause.'}</span></p></div>
      <button className={saved ? '' : 'primary'} disabled={!due.length} onClick={() => start(sessionOf(due, 'mistakes'))}>{saved ? 'Re-test due questions and discard saved session' : 'Re-test due questions'}</button>
    </section>

    <section ref={list} className="log"><h2 tabIndex={-1}>Open mistakes</h2>
      <fieldset className="chips"><legend>Cause, with the number of open mistakes</legend>
        {filters.map(([id, label]) => <label key={id}><input type="radio" name="cause-filter" checked={cause === id} onChange={() => setCause(id)} /><span>{label} <b>{fits(id).length}</b></span></label>)}</fieldset>
      {cause === 'lookup' && <p>To get faster at finding the right section, <button className="link" onClick={() => go('lookup')}>practice in Code Lookup</button>.</p>}
      {cause === 'calculation' && <p>To repeat the code sums with new numbers, <button className="link" onClick={() => go('lab')}>use Code Lab</button>.</p>}
      <p className="field"><label htmlFor="mistake-area">Content area</label>
        <select id="mistake-area" value={area} onChange={e => setArea(e.target.value as AreaId | '')}>
          <option value="">All areas</option>{data.exam.areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></p>
      <p role="status" className="sr">{message}</p>
      {groups.map(([title, group]) => group.length > 0 && <section key={title}><h3>{title} <span className="soft">({group.length})</span></h3>
        <ul>{group.map(m => <li key={m.question.id}>
          <div>
            <Stem id={`stem-${m.question.id}`} text={m.question.stem} />
            <p className="soft">{areaName(m.question.area)}. Missed {showDay(m.wrongOn, today)}{m.confident && <>, <b>and you were certain</b></>}.</p>
          </div>
          <div className="side">
            <p className="days"><span className="steps" aria-hidden="true">{Array.from({ length: DAYS_TO_CLEAR }, (_, i) => <i key={i} className={i < m.rightDays ? 'on' : ''} />)}</span>Right on {m.rightDays} of {DAYS_TO_CLEAR} days</p>
            <p className="cause"><label htmlFor={`cause-${m.question.id}`}>Cause</label>
              <select id={`cause-${m.question.id}`} aria-describedby={`stem-${m.question.id}`} value={m.cause ?? ''} onChange={e => void change(m.question.id, shown.indexOf(m), e.target.value as Cause | '')}>
                <option value="">Not set</option>{CAUSES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></p>
          </div>
          {failed === m.question.id && <p role="alert" className="bad">The cause was not saved. Another program may be using the progress file. Choose it again in a moment.</p>}
        </li>)}</ul></section>)}</section>
    {history}
  </div>
}

/** A stem cut to a few lines, with a button for the rest only when there is more. */
function Stem({ id, text }: { id: string; text: string }) {
  const p = useRef<HTMLParagraphElement>(null)
  const [cut, setCut] = useState(false), [all, setAll] = useState(false)
  const button = useId()
  useLayoutEffect(() => {
    if (all) return
    const measure = () => setCut(p.current!.scrollHeight > p.current!.clientHeight + 2)
    const seen = new ResizeObserver(measure)
    measure(); seen.observe(p.current!)
    return () => seen.disconnect()
  }, [all, text])
  return <><p ref={p} id={id} className={all ? 'missed' : 'missed cut'}>{text}</p>
    {(cut || all) && <button id={button} className="link" aria-expanded={all} aria-labelledby={`${button} ${id}`} onClick={() => setAll(!all)}>{all ? 'Show less' : 'Show full question'}</button>}</>
}
