import { Fragment, useEffect, useRef, useState } from 'react'
import { grade, isAnswered } from '../core/grade'
import type { Bootstrap, Confidence, History, PracticeSession, Question, Response, SessionItem } from '../core/types'
import { Feedback } from './Feedback'
import { ExhibitImage, QuestionInput } from './QuestionInput'
import { QuestionTools } from './QuestionTools'
import { CausePicker } from './views/CausePicker'
import './practice.css'

const LEVELS: [Confidence, string][] = [['guess', 'Guess'], ['fairly', 'Fairly sure'], ['certain', 'Certain']]
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

const LABEL = /^([^.:]{1,60}:)( .+)$/
/** Stems are plain text with line breaks. Lines between the first and the last, or lines set apart by a blank line, are a list. The text itself is never changed. */
export function Stem({ text }: { text: string }) {
  const lines = text.split('\n'), spaced = lines.includes('')
  const listed = lines.map((l, i) => {
    if (!l || l.endsWith(':')) return false
    if (spaced) return !!(lines[i - 1] || lines[i + 1])
    return i > 0 && (i < lines.length - 1 || LABEL.test(l))
  })
  return <>{lines.map((l, i) => {
    const [, label, rest] = (listed[i] && LABEL.exec(l)) || []
    return <Fragment key={i}>{i > 0 && '\n'}{l && <span className={listed[i] ? 'given' : 'ask'}>{label ? <><b>{label}</b>{rest}</> : l}</span>}</Fragment>
  })}</>
}

/** The question with its input, beside its scenario if it has one. `items` are all the questions of the session or exam. */
export function Stage({ data, question, item, items, top, locked, onChange, children }: { data: Bootstrap; question: Question; item: SessionItem; items: { questionId: string }[]; top: React.Ref<HTMLHeadingElement>; locked: boolean; onChange: (r: Response) => void; children?: React.ReactNode }) {
  const vignette = data.vignettes.find(v => v.id === question.vignetteId)
  const linked = vignette ? items.filter(i => data.questions.find(q => q.id === i.questionId)?.vignetteId === vignette.id) : []
  return <div className={vignette ? (question.exhibit ? 'split wide' : 'split') : 'single'}>
    {vignette && <section className="scenario" tabIndex={0} aria-label="Scenario">
      <h2>{vignette.title}</h2>
      {vignette.scenario.map(p => <p key={p}>{p}</p>)}
      {vignette.exhibit && <ExhibitImage exhibit={vignette.exhibit} src={data.exhibits[vignette.exhibit.file]} />}
    </section>}
    <section className="question">
      {vignette && <p className="soft">{linked.length > 1 ? `${linked.findIndex(i => i.questionId === question.id) + 1} of ${linked.length} on this scenario` : 'One question on this scenario'}</p>}
      <h1 className="stem" ref={top} tabIndex={-1}><Stem text={question.stem} /></h1>
      <QuestionInput key={question.id} question={question} item={item} src={question.exhibit && data.exhibits[question.exhibit.file]} locked={locked} onChange={onChange} />
      {children}
    </section>
  </div>
}

interface Props { data: Bootstrap; session: PracticeSession; onSave: (s: PracticeSession) => void; onHistory: (h: History) => void; onQuestion: (q: Question) => void; onLeave: () => void; onFinish: () => void }

export function Practice({ data, session, onSave, onHistory, onQuestion, onLeave, onFinish }: Props) {
  const item = session.items[session.index]
  const question = data.questions.find(q => q.id === item?.questionId)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const send = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (error) send.current?.focus() }, [error])
  // Ctrl+Enter submits from anywhere on the page. A held key is ignored, and so is a press that Feedback has already used to move on.
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || !e.ctrlKey || e.defaultPrevented || !send.current || document.querySelector('dialog[open]')) return
      e.preventDefault()
      if (!e.repeat) send.current.click()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [])
  const top = useRef<HTMLHeadingElement>(null)
  const latest = useRef({ session, onSave })
  latest.current = { session, onSave }

  useEffect(() => { top.current?.focus(); window.scrollTo(0, 0) }, [session.index])

  // Count time only while the question is open and visible, and save it every second.
  useEffect(() => {
    if (!item || item.correct !== undefined || busy) return
    const t = setInterval(() => {
      if (document.hidden) return
      const { session: s, onSave: save } = latest.current
      save({ ...s, items: s.items.map((it, i) => i === s.index ? { ...it, seconds: it.seconds + 1 } : it) })
    }, 1000)
    return () => clearInterval(t)
  }, [session.index, item?.correct, busy])

  if (!item || !question) {
    const right = session.items.filter(i => i.correct).length
    const sure = session.items.filter(i => i.correct === false && i.confidence === 'certain').length
    return <div className="page complete"><h1 ref={top} tabIndex={-1}>Session complete</h1>
      <p className="big">{right} of {session.items.length} correct</p>
      <p>{sure ? `You were certain on ${sure} that you missed. ${sure === 1 ? 'It is' : 'They are'} marked in your mistakes log.` : 'You missed none that you were certain on.'}</p>
      {session.mode === 'diagnostic' && <>
        <h2>Your starting point</h2>
        <table><thead><tr><th scope="col">Area</th><th scope="col">Right</th></tr></thead>
          <tbody>{data.exam.areas.map(a => {
            const mine = session.items.filter(i => data.questions.find(q => q.id === i.questionId)?.area === a.id)
            return <tr key={a.id}><th scope="row">{a.name}</th><td>{mine.filter(i => i.correct).length} of {mine.length}</td></tr>
          })}</tbody></table>
        <p className="soft">With 4 to 6 questions in each area, this is a rough first look. Today now ranks your topics by these results, and gets surer as you practice.</p></>}
      <button className="primary" onClick={onFinish}>{session.mode === 'lesson' ? 'Back to lesson' : 'Done'}</button></div>
  }

  const update = (change: Partial<typeof item>) => onSave({ ...session, items: session.items.map((it, i) => i === session.index ? { ...it, ...change } : it) })
  const answered = item.correct !== undefined
  const ready = isAnswered(question, item.response)
  const submit = async () => {
    setBusy(true); setError('')
    try {
      onHistory(await window.idfx.submit(session))
      onSave({ ...latest.current.session, items: latest.current.session.items.map((it, i) => i === session.index ? { ...it, correct: grade(question, it.response) } : it) })
    } catch { setError(`Your answer was not saved. Another program may be using the progress file. Submit again in a moment.`) }
    setBusy(false)
  }
  const area = data.exam.areas.find(a => a.id === question.area)

  return (
    <div className="practice">
      <header className="top">
        <span className="count">Question {session.index + 1} of {session.items.length}</span>
        <span className="area">{area?.name}</span>
        {question.status !== 'verified' && <span className="flag">Not verified</span>}
        {!data.settings.hideTimer && <span className="time" role="timer" aria-label={`Time on this question ${clock(item.seconds)}`}>{clock(item.seconds)}</span>}
        <button onClick={onLeave}>Save and leave</button>
      </header>
      <Stage data={data} question={question} item={item} items={session.items} top={top} locked={answered || busy} onChange={response => update({ response })}>
        {answered && <Feedback question={question} item={item} tools={<QuestionTools question={question} onQuestion={onQuestion} />}
          last={session.index + 1 === session.items.length} onNext={() => onSave({ ...session, index: session.index + 1 })}>
          {!item.correct && <CausePicker questionId={question.id} history={data.history} onHistory={onHistory} />}
        </Feedback>}
      </Stage>
      {/* Outside the question, so that confidence and Submit stay in one place whatever its length. */}
      {!answered && <footer className="send">
        {error && <p role="alert" className="bad">{error}</p>}
        <fieldset className="confidence" disabled={busy}><legend>How sure are you?</legend>
          {LEVELS.map(([v, label]) => <label key={v}><input type="radio" name="confidence" checked={item.confidence === v} onChange={() => update({ confidence: v })} />{label}</label>)}
        </fieldset>
        <button ref={send} className="primary" aria-keyshortcuts="Control+Enter" disabled={!ready || !item.confidence || busy} onClick={submit}>Submit answer</button>
        <p className="soft" role="status">{!ready ? (question.type === 'drag_place' ? 'Place every item to continue.' : question.type === 'fill_blank' ? 'Enter a number to continue.' : 'Choose an answer to continue.') : !item.confidence ? 'Choose how sure you are.' : ''}</p>
        {ready && item.confidence && <span className="soft small hint">or press Ctrl+Enter</span>}
      </footer>}
    </div>
  )
}
