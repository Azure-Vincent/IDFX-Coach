import { useEffect, useRef, useState } from 'react'
import { isAnswered } from '../core/grade'
import { at, inOverview, leave, resume, step, takeBreak, tick, update } from '../core/mock'
import type { Bootstrap, History, MockExam } from '../core/types'
import { Calculator } from './Calculator'
import { Stage } from './Practice'
import './mock.css'

export const clock = (s: number) => `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const spoken = (s: number) => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return [h && `${h} ${h === 1 ? 'hour' : 'hours'}`, `${m} ${m === 1 ? 'minute' : 'minutes'}`].filter(Boolean).join(' ') }
const WARN = [1800, 300], SAVE_EVERY = 5
/** A longer gap between two ticks means that the computer slept, so it does not count. */
const MAX_GAP = 90

interface Props { data: Bootstrap; exam: MockExam; onSave: (e: MockExam) => void; onLeave: (e: MockExam) => void; onDone: (h: History, id: string) => void }

export function MockRun({ data, exam, onSave, onLeave, onDone }: Props) {
  // The clock runs here, so that each second redraws only the exam. Every action is saved at once, and the clock every few seconds.
  const [e, set] = useState(exam), now = useRef(exam), [said, setSaid] = useState('')
  const [calc, setCalc] = useState(false), [failed, setFailed] = useState(false), [filter, setFilter] = useState<'all' | 'blank' | 'flagged'>('all')
  const sending = useRef(false), end = useRef<HTMLDialogElement>(null), pause = useRef<HTMLDialogElement>(null), out = useRef<HTMLDialogElement>(null), top = useRef<HTMLHeadingElement>(null), calcButton = useRef<HTMLButtonElement>(null)
  const put = (next: MockExam, save = true) => { set(now.current = next); if (save) onSave(next) }
  const send = async () => {
    if (sending.current) return
    sending.current = true; setFailed(false)
    try { onDone(await window.idfx.finishMock(now.current), now.current.id) } catch { sending.current = false; setFailed(true) }
  }
  useEffect(() => {
    let last = Date.now(), since = 0
    // The app may have closed after the time ran out and before the result was stored.
    if (!now.current.secondsLeft) void send()
    const t = setInterval(() => {
      const gap = Math.round((Date.now() - last) / 1000)
      // Someone set the computer's clock back.
      if (gap < 0) last = Date.now()
      if (gap < 1 || sending.current) return
      last += gap * 1000
      const before = now.current.secondsLeft, used = gap > MAX_GAP ? 0 : gap
      if (!before) return
      since += used
      const next = tick(now.current, used), warn = WARN.find(w => before > w && next.secondsLeft <= w)
      if (warn) setSaid(`${spoken(warn)} left`)
      put(next, since >= SAVE_EVERY); if (since >= SAVE_EVERY) since = 0
      if (!next.secondsLeft) void send()
    }, 1000)
    return () => clearInterval(t)
  }, [])
  // Closing the window stops the clock, so it counts as leaving. A crash does not.
  useEffect(() => {
    const close = () => { if (!sending.current && now.current.secondsLeft) onSave(leave(now.current)) }
    window.addEventListener('beforeunload', close)
    return () => window.removeEventListener('beforeunload', close)
  }, [])

  const overview = inOverview(e), item = e.items[e.index], question = item && data.questions.find(q => q.id === item.questionId)
  const back = step(e, -1), next = step(e, 1), over = !e.secondsLeft
  useEffect(() => { top.current?.focus(); window.scrollTo(0, 0) }, [e.index, e.onBreak, failed, over])
  // Ctrl+Enter goes on from anywhere on the page, as it does in practice.
  useEffect(() => {
    const press = (ev: KeyboardEvent) => {
      if (ev.key !== 'Enter' || !ev.ctrlKey || failed || document.querySelector('dialog[open]')) return
      ev.preventDefault()
      const x = now.current, to = step(x, 1)
      if (!ev.repeat && !x.onBreak && !inOverview(x) && x.secondsLeft && to !== null) put(at(x, to))
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [failed])

  const done = (i: MockExam['items'][number]) => { const q = data.questions.find(x => x.id === i.questionId); return !!q && isAnswered(q, i.response) }
  const blank = e.items.filter(i => !done(i)).length, flagged = e.items.filter(i => i.flagged && !i.locked).length, locked = e.items.filter(i => i.locked).length
  const left = <span className="time" role="timer" aria-label={`Time left ${spoken(e.secondsLeft)}`}>{clock(e.secondsLeft)} left</span>

  if (over || failed) return <div className="page"><h1 ref={top} tabIndex={-1}>{over ? 'Time is up' : 'Your exam was not saved'}</h1>
    {failed ? <><p role="alert" className="bad">Another program may be using the progress file. Your answers are still here.</p><div className="actions"><button className="primary" onClick={() => void send()}>Try again</button>
      {!over && <button onClick={() => setFailed(false)}>Back to the exam</button>}</div></> : <p>Your answers are being marked.</p>}</div>

  if (e.onBreak) return <div className="page"><h1 ref={top} tabIndex={-1}>On a break</h1>
    <p className="big">{left}</p>
    <p>The clock is still running, as it does in the real exam. {locked} {locked === 1 ? 'question that you opened is' : 'questions that you opened are'} now locked.</p>
    <button className="primary" onClick={() => put(resume(now.current))}>End break</button><p role="status" className="sr">{said}</p></div>

  const shown = e.items.map((i, k) => ({ i, k })).filter(({ i }) => filter === 'all' || (filter === 'blank' ? !done(i) : i.flagged))
  return <div className="practice sitting">
    <header className="top">
      <span className="count">{overview ? 'Overview' : `Question ${e.index + 1} of ${e.items.length}`}</span>
      {left}
      <button ref={calcButton} aria-expanded={calc} onClick={() => setCalc(!calc)}>Calculator</button>
      <button onClick={() => pause.current?.showModal()}>Take a break</button>
      <button onClick={() => out.current?.showModal()}>Leave</button>
    </header>
    {calc && <Calculator onClose={() => { setCalc(false); calcButton.current?.focus() }} />}
    {overview || !question ? <div className="single overview">
      <h1 ref={top} tabIndex={-1}>Overview</h1>
      <p>{e.items.length - blank} answered, {blank} not answered, {flagged} flagged{locked > 0 && `, ${locked} locked after a break`}. An unanswered question counts as wrong.</p>
      <fieldset className="chips show"><legend>Show</legend>{([['all', 'All'], ['blank', 'Not answered'], ['flagged', 'Flagged']] as const).map(([id, label]) =>
        <label key={id}><input type="radio" name="show" checked={filter === id} onChange={() => setFilter(id)} />{label}</label>)}</fieldset>
      {shown.length ? <ol className="grid">{shown.map(({ i, k }) => <li key={k}><button disabled={i.locked} onClick={() => put(at(now.current, k))} className={done(i) ? 'given-answer' : ''}>
        <span className="sr">Question </span><b>{k + 1}</b> <span>{i.locked ? 'Locked' : i.flagged ? 'Flagged' : done(i) ? 'Done' : i.viewed ? 'Blank' : 'New'}</span>{(i.locked || i.flagged) && <> <span className="sr">{done(i) ? 'answered' : 'not answered'}{i.locked && i.flagged && ', flagged'}</span></>}</button></li>)}</ol> : <p>None.</p>}
    </div> : <Stage data={data} question={question} item={item} items={e.items} top={top} locked={false} onChange={response => put(update(now.current, { response }))} />}
    <footer className="send turn">
      <button disabled={back === null} onClick={() => back !== null && put(at(now.current, back))}>Previous</button>
      {!overview && <button aria-pressed={!!item?.flagged} className="flagger" onClick={() => put(update(now.current, { flagged: !item?.flagged }))}>{item?.flagged ? 'Flagged for review' : 'Flag for review'}</button>}
      {!overview && <button onClick={() => put(at(now.current, e.items.length))}>Overview</button>}
      {overview ? <button className="primary" onClick={() => end.current?.showModal()}>End exam</button>
        : <button className="primary" aria-keyshortcuts="Control+Enter" onClick={() => next !== null && put(at(now.current, next))}>{next === e.items.length ? 'Go to overview' : 'Next'}</button>}
    </footer>
    <p role="status" className="sr">{said}</p>
    <dialog ref={end} className="ask" aria-labelledby="ask-end"><h2 id="ask-end">End the exam?</h2>
      <p>{blank ? `${blank} ${blank === 1 ? 'question is' : 'questions are'} not answered and will count as wrong.` : 'Every question is answered.'} You cannot come back to this exam afterwards.</p>
      <div className="actions"><button className="primary" onClick={() => { end.current?.close(); void send() }}>End exam and see results</button><button autoFocus onClick={() => end.current?.close()}>Keep working</button></div></dialog>
    <dialog ref={pause} className="ask" aria-labelledby="ask-break"><h2 id="ask-break">Take a break?</h2>
      <p>The clock keeps running. You cannot return to any question that you have opened, flagged ones included.</p>
      <div className="actions"><button className="primary" onClick={() => { pause.current?.close(); setCalc(false); put(takeBreak(now.current)) }}>Start break</button><button autoFocus onClick={() => pause.current?.close()}>Keep working</button></div></dialog>
    <dialog ref={out} className="ask" aria-labelledby="ask-out"><h2 id="ask-out">Leave the exam?</h2>
      <p>The clock stops until you continue. The real exam never stops its clock, so your results will say that you left. Questions that you have opened will be locked.</p>
      <div className="actions"><button className="primary" onClick={() => onLeave(now.current)}>Save and leave</button><button autoFocus onClick={() => out.current?.close()}>Keep working</button></div></dialog>
  </div>
}
