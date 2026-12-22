import { useEffect, useRef, useState } from 'react'
import { grade, isAnswered } from '../core/grade'
import type { Bootstrap, Confidence, History, PracticeSession, Response } from '../core/types'
import { Feedback } from './Feedback'
import { ExhibitImage, QuestionInput } from './QuestionInput'
import { CausePicker } from './views/CausePicker'
import './practice.css'

const LEVELS: [Confidence, string][] = [['guess', 'Guess'], ['fairly', 'Fairly sure'], ['certain', 'Certain']]
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

interface Props { data: Bootstrap; session: PracticeSession; onSave: (s: PracticeSession) => void; onHistory: (h: History) => void; onLeave: () => void; onFinish: () => void }

export function Practice({ data, session, onSave, onHistory, onLeave, onFinish }: Props) {
  const item = session.items[session.index]
  const question = data.questions.find(q => q.id === item?.questionId)
  const vignette = data.vignettes.find(v => v.id === question?.vignetteId)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const send = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (error) send.current?.focus() }, [error])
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
    return <div className="page"><h1 ref={top} tabIndex={-1}>Session complete</h1>
      <p className="big">{right} of {session.items.length} correct</p>
      <p>{sure ? `You were certain on ${sure} that you missed. Review those first.` : 'You had no confident mistakes.'}</p>
      {session.mode === 'samples' && <p className="soft">These were samples, so they do not count toward your progress.</p>}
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
  const linked = vignette ? session.items.filter(i => data.questions.find(q => q.id === i.questionId)?.vignetteId === vignette.id) : []

  return (
    <div className="practice">
      <header className="top">
        <span>Question {session.index + 1} of {session.items.length}</span>
        <span>{area?.name}</span>
        {question.status !== 'verified' && <span className="flag">Sample, not verified</span>}
        <span aria-label={`Time on this question ${clock(item.seconds)}`}>{clock(item.seconds)}</span>
        <button onClick={onLeave}>Save and leave</button>
      </header>
      <div className={vignette ? (question.exhibit ? 'split wide' : 'split') : 'single'}>
        {vignette && <section className="scenario" tabIndex={0} aria-label="Scenario">
          <h2>{vignette.title}</h2>
          {vignette.scenario.map(p => <p key={p}>{p}</p>)}
          {vignette.exhibit && <ExhibitImage exhibit={vignette.exhibit} src={data.exhibits[vignette.exhibit.file]} />}
        </section>}
        <section className="question">
          {vignette && <p className="soft">Scenario question {linked.indexOf(item) + 1} of {linked.length}</p>}
          <h1 className="stem" ref={top} tabIndex={-1}>{question.stem}</h1>
          <QuestionInput key={question.id} question={question} item={item} src={question.exhibit && data.exhibits[question.exhibit.file]} locked={answered || busy}
            onChange={(response: Response) => update({ response })} />
          {!answered && <>
            <fieldset className="confidence" disabled={busy}><legend>How sure are you?</legend>
              {LEVELS.map(([v, label]) => <label key={v}><input type="radio" name="confidence" checked={item.confidence === v} onChange={() => update({ confidence: v })} />{label}</label>)}
            </fieldset>
            <button ref={send} className="primary" disabled={!ready || !item.confidence || busy} onClick={submit}>Submit answer</button>
            <p className="soft" role="status">{!ready ? (question.type === 'drag_place' ? 'Place every item to continue.' : question.type === 'fill_blank' ? 'Enter a number to continue.' : 'Choose an answer to continue.') : !item.confidence ? 'Choose how sure you are.' : ''}</p>
            {error && <p role="alert" className="bad">{error}</p>}
          </>}
          {answered && <Feedback question={question} item={item}
            last={session.index + 1 === session.items.length} onNext={() => onSave({ ...session, index: session.index + 1 })}>
            {!item.correct && session.mode !== 'samples' && <CausePicker questionId={question.id} history={data.history} onHistory={onHistory} />}
          </Feedback>}
        </section>
      </div>
    </div>
  )
}
