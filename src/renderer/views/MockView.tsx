import { useEffect, useMemo, useRef, useState } from 'react'
import { buildMock, examsLeft, result, resume, type MockResult } from '../../core/mock'
import type { MockExam, Question } from '../../core/types'
import { Feedback } from '../Feedback'
import { TYPES } from '../Home'
import { Stage } from '../Practice'
import { QuestionTools } from '../QuestionTools'
import type { ViewProps } from '../view'
import { CausePicker } from './CausePicker'
import '../mock.css'

const day = (at: string) => new Date(at).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })
const percent = (t: { right: number; total: number }) => t.total ? `${Math.round(t.right / t.total * 100)}%` : ''

export function MockView(p: ViewProps) {
  const past = p.data.history.mocks, open = past.find(e => e.id === p.param)
  if (open) return <Result key={open.id} {...p} exam={open} />
  return <Start {...p} />
}

function Start({ data, go, sit }: ViewProps) {
  const { exam, history, mock } = data, left = useMemo(() => examsLeft(exam, data.questions, history.mocks), [exam, data.questions, history.mocks])
  const [failed, setFailed] = useState(false)
  const begin = () => { const e = buildMock(exam, data.questions, history.mocks, data.clashes); if (e) sit(e); else setFailed(true) }
  const opened = mock?.items.filter(i => i.viewed).length ?? 0
  return <div className="page mock">
    <h1>Mock exam</h1>
    <p>{exam.items.total} questions in {exam.minutes / 60} hours, in the same proportions as the exam. You see no answers until the end.</p>
    {mock ? <section className="resume"><h2>Exam in progress</h2>
      <p>{opened} of {mock.items.length} questions opened, {Math.floor(mock.secondsLeft / 3600)} h {Math.floor(mock.secondsLeft / 60) % 60} min left. {mock.items.some(i => i.locked) && 'Questions that you had opened are locked.'}</p>
      <button className="primary" onClick={() => sit(resume(mock))}>Continue exam</button></section>
      : <section className="resume"><h2>New exam</h2>
        <p>{left ? `${left === 1 ? 'One full exam' : `${left} full exams`} of questions you have not seen ${left === 1 ? 'is' : 'are'} left.` : 'You have used all the new exams. The next one repeats questions, oldest first, so its result will look better than it should.'}</p>
        {failed && <p role="alert" className="bad">There are too few verified questions for a full exam. Clear your reports at the foot of the Practice screen, and try again.</p>}
        <button className="primary" onClick={begin}>Start exam</button></section>}

    <section><h2>How it works</h2>
      <ul>
        <li>The clock starts at once and runs down from {exam.minutes / 60} hours. The exam ends by itself when the time is up.</li>
        <li>You can move back and forth, change answers and flag questions.</li>
        <li>A break does not stop the clock. After it, you cannot return to questions that you have opened.</li>
        <li>There is an on-screen calculator. Have nothing else with you.</li>
        <li>Your result counts {exam.areas.reduce((n, a) => n + a.weight, 0)} questions. The others do not count, as in the real exam, and you are not told which they are.</li>
      </ul>
      <p className="soft">Two things differ from the real exam. It supplies the text of the building codes, and this one does not yet. It also gives a scaled score, which this app cannot work out, because CIDQ does not publish the conversion.</p></section>

    {history.mocks.length > 0 && <section><h2 id="past">Your exams</h2><div className="scroll"><table aria-labelledby="past">
      <thead><tr><th scope="col">Date</th><th scope="col">Right, of those that count</th><th scope="col">Time used</th><th scope="col">Details</th></tr></thead>
      <tbody>{[...history.mocks].reverse().map(e => { const r = result(e, exam, data.questions); return <tr key={e.id}><th scope="row">{day(e.finishedAt!)}</th><td>{r.scored.right} of {r.scored.total}</td><td>{r.usedMinutes} min</td>
        <td><button className="link" aria-label={`Open results of ${day(e.finishedAt!)}`} onClick={() => go('mock', e.id)}>Open results</button></td></tr> })}</tbody></table></div></section>}
  </div>
}

type Show = 'wrong' | 'blank' | 'flagged' | 'all'
function Result({ data, go, exam: e, onHistory, onQuestion }: ViewProps & { exam: MockExam }) {
  const r: MockResult = useMemo(() => result(e, data.exam, data.questions), [e, data.exam, data.questions])
  const byId = useMemo(() => new Map(data.questions.map(q => [q.id, q])), [data.questions])
  const rows = e.items.flatMap((i, k) => { const q = byId.get(i.questionId); return q ? [{ i, k, q }] : [] })
  const lists: [Show, string, typeof rows][] = [['wrong', 'Wrong', rows.filter(x => x.i.answered && !x.i.correct)], ['blank', 'Not answered', rows.filter(x => !x.i.answered)], ['flagged', 'Flagged', rows.filter(x => x.i.flagged)], ['all', 'All', rows]]
  const [show, setShow] = useState<Show>(lists.find(l => l[2].length)![0]), [open, setOpen] = useState<number | null>(null)
  const list = lists.find(l => l[0] === show)![2], here = list.findIndex(x => x.k === open)
  const top = useRef<HTMLHeadingElement>(null), last = useRef<number | null>(null)
  useEffect(() => {
    if (open !== null) { last.current = open; window.scrollTo(0, 0); return }
    // Back in the list, the focus returns to the question that was open.
    const row = last.current !== null && document.getElementById(`mock-${last.current}`)
    if (row) row.focus()
  }, [open])

  if (here >= 0) {
    const { i, k, q } = list[here]!, area = data.exam.areas.find(a => a.id === q.area), end = here + 1 === list.length
    return <div className="practice">
      <header className="top"><span className="count">Question {k + 1} of {e.items.length}</span><span className="area">{area?.name}</span>
        <span className="time">{Math.floor(i.seconds / 60)}:{String(i.seconds % 60).padStart(2, '0')}</span><button onClick={() => setOpen(null)}>Back to results</button></header>
      <Stage key={k} data={data} question={q} item={{ ...i, optionOrder: i.optionOrder }} items={e.items} top={top} locked onChange={() => {}}>
        {q.revision !== i.revision && <p className="note">This question has changed since your exam, so your answer may not match what you see here.</p>}
        <Feedback question={q} item={i} blank={!i.answered} last={end} next={end ? 'Back to results' : 'Next in this list'} onNext={() => setOpen(end ? null : list[here + 1]!.k)}
          tools={<QuestionTools question={q} onQuestion={(x: Question) => onQuestion(x)} />}>
          {i.answered && !i.correct && <CausePicker questionId={q.id} history={data.history} onHistory={onHistory} />}
        </Feedback>
      </Stage></div>
  }
  const walls = r.topics.wall_removal, target = Math.floor((data.exam.minutes - 20) * 60 / data.exam.items.total)
  const weak = r.tasks.filter(t => t.right < t.total).slice(0, 4)
  const type = (t: Question['type']) => TYPES.find(x => x[0] === t)![1]
  return <div className="page mock">
    <p><button className="link" onClick={() => go('mock')}>All mock exams</button></p>
    <h1>Mock exam, {day(e.finishedAt!)}</h1>
    <section className="resume"><p className="big">{r.scored.right} of {r.scored.total} right</p>
      <p>You used {r.usedMinutes} of {e.minutes} minutes, about {r.average} seconds for each question that you opened. The exam pace is {target} seconds, with 20 minutes kept in reserve.</p>
      {r.unanswered > 0 && <p>{r.unanswered} {r.unanswered === 1 ? 'question was' : 'questions were'} not answered.</p>}
      {(e.leaves > 0 || e.repeated > 0) && <p>{e.leaves > 0 && `You left ${e.leaves === 1 ? 'once' : `${e.leaves} times`}, which stopped the clock. `}{e.repeated > 0 && `${e.repeated} questions were repeats from earlier exams, so this result may look too good.`}</p>}
      <p className="soft">This is a share of right answers. It is not a scaled score, and it does not say whether you would pass.</p></section>

    <section><h2 id="by-area">By content area</h2><div className="scroll"><table aria-labelledby="by-area">
      <thead><tr><th scope="col">Area</th><th scope="col">Right</th><th scope="col">Share</th></tr></thead>
      <tbody>{r.areas.map(a => <tr key={a.area}><th scope="row">{a.name}</th><td>{a.right} of {a.total}</td><td>{percent(a)}</td></tr>)}</tbody></table></div>
      <p className="soft">{r.areas.reduce((n, a) => n + a.total, 0) === r.scored.total ? 'These rows add up to your result. ' : 'A question from this exam has since left the app, so the rows do not add up to your result. '}The lists below also include the {e.items.length - r.scored.total} questions that do not count.</p></section>

    {(weak.length > 0 || walls) && <section><h2>Study next</h2>
      <ul className="next-steps">{weak.map(t => <li key={t.task}><button className="link" onClick={() => go('weak', t.task)}>{t.name}</button> <span className="soft">{t.right} of {t.total} right</span></li>)}
        {walls && <li><button className="link" onClick={() => go('practice')}>Which walls come out?</button> <span className="soft">{walls.right} of {walls.total} right on floor plans</span></li>}</ul></section>}

    <section><h2 id="by-type">By question type</h2><div className="scroll"><table aria-labelledby="by-type">
      <thead><tr><th scope="col">Type</th><th scope="col">Right</th><th scope="col">Share</th></tr></thead>
      <tbody>{r.types.map(t => <tr key={t.type}><th scope="row">{type(t.type)}</th><td>{t.right} of {t.total}</td><td>{percent(t)}</td></tr>)}</tbody></table></div></section>

    <section className="answers"><h2>Go through your answers</h2>
      <p>Questions that you answered wrong are also in your mistakes, to try again on later days.</p>
      <fieldset className="chips"><legend>Show</legend>{lists.map(([id, label, l]) => <label key={id}><input type="radio" name="answers" checked={show === id} disabled={!l.length} onChange={() => setShow(id)} /><span>{label} <b>{l.length}</b></span></label>)}</fieldset>
      <ol className="review">{list.map(({ i, k, q }) => <li key={k}><button id={`mock-${k}`} className="row" onClick={() => setOpen(k)}><b>{k + 1}</b><span className="text">{q.stem.replace(/\s+/g, ' ')}</span>
        <span className={i.correct ? 'good' : 'bad'}>{i.correct ? 'Right' : i.answered ? 'Wrong' : 'Not answered'}</span></button></li>)}</ol></section>
  </div>
}
