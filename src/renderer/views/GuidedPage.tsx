import { useRef, useState } from 'react'
import { localDay } from '../../core/dates'
import { checkQuestions, checkResult, isLater, laterQuestions, learning, openCheck, readState } from '../../core/lessons'
import { sessionOf } from '../../core/session'
import type { GuidedLesson, Lesson, ReasonedExample } from '../../core/types'
import { ExhibitImage } from '../QuestionInput'
import type { ViewProps } from '../view'
import { date, day, LessonSources } from './LessonParts'
import { InlineText, Markdown } from './Markdown'
import { Glossary } from './Term'

const Example = ({ x }: { x: ReasonedExample }) => <>
  <Markdown text={x.situation} />
  <ol className="reasoned">{x.steps.map((s, i) => <li key={i}><p><InlineText text={s.do} /></p><p className="soft"><InlineText text={s.why} /></p></li>)}</ol>
  <Markdown text={`**Result:** ${x.result}`} /></>

/** Prewritten text that opens under its button. */
function More({ show, hide, children }: { show: string; hide: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return <div className="more"><button aria-expanded={open} onClick={() => setOpen(!open)}>{open ? hide : show}</button>
    {open && <div className="opened">{children}</div>}</div>
}

function TryIt({ x }: { x: GuidedLesson['tryIt'] }) {
  const [hints, setHints] = useState(0), [solved, setSolved] = useState(false)
  const more = hints < x.hints.length
  return <section><h2>Now you try</h2><Markdown text={x.problem} />
    <div aria-live="polite">{x.hints.slice(0, hints).map((h, i) => <div className="hint" key={i}><b>Hint {i + 1}.</b> <InlineText text={h} /></div>)}</div>
    <div className="actions">
      <button disabled={!more} onClick={() => setHints(hints + 1)}>{more ? `Show hint ${hints + 1} of ${x.hints.length}` : 'All hints shown'}</button>
      <button aria-expanded={solved} onClick={() => setSolved(!solved)}>{solved ? 'Hide the solution' : 'Show the full solution'}</button></div>
    {solved && <div className="opened">{x.solution.map((s, i) => <Markdown key={i} text={s} />)}<Markdown text={`**Answer:** ${x.answer}`} /></div>}
  </section>
}

export function GuidedPage({ data, go, start, resume, onHistory, lesson: l, before, after }: ViewProps & { lesson: GuidedLesson; before?: Lesson; after?: Lesson }) {
  const [saved, setSaved] = useState(''), [failed, setFailed] = useState('')
  const checkHeading = useRef<HTMLHeadingElement>(null)
  const area = data.exam.areas.find(a => a.id === l.area)!, task = area.tasks.find(t => t.id === l.task)
  const progress = data.history.lessons[l.id], state = readState(l, progress), { attempts } = data.history
  const quick = checkQuestions(l, data.questions), later = laterQuestions(l, data.questions)
  const result = checkResult(l, attempts), now = learning(l, attempts, localDay(new Date()))
  const open = openCheck(l, data.sessions.lesson), openLater = !!open && isLater(l, open)
  const other = data.sessions.lesson && data.lessons.find(x => x.id !== l.id && openCheck(x, data.sessions.lesson))
  const confused = !!data.history.confused[l.id]
  const needs = l.prerequisites.flatMap(p => { const x = data.lessons.find(y => y.id === p.lessonId && y.status !== 'retired'); return x ? [{ ...p, title: x.title }] : [] })

  const write = async (what: Promise<Parameters<typeof onHistory>[0]>, done: string) => {
    setSaved(''); setFailed('')
    try { onHistory(await what); setSaved(done) }
    catch { setFailed('That was not saved. Another program may be using the progress file. Try again in a moment.') }
  }
  const mark = (read: boolean) => write(window.idfx.markLessonRead(l.id, l.revision, read), read ? 'Marked as read.' : 'Marked as unread.')
  const flag = () => write(window.idfx.flagLesson(l.id, !confused), '')
  const begin = (questions: NonNullable<typeof quick>) => {
    // Taking the check means the lesson was read, so it leaves the reading plan.
    if (state !== 'read') window.idfx.markLessonRead(l.id, l.revision, true).then(onHistory, () => {})
    start(sessionOf(questions, 'lesson', { lessonId: l.id }))
  }
  const toCheck = () => { checkHeading.current?.scrollIntoView(); checkHeading.current?.focus({ preventScroll: true }) }

  const due = now.stage === 'due' && !!later
  const status = open ? `You have a check in progress, on question ${open.index + 1} of ${open.items.length}.`
    : now.stage === 'learned' ? 'You have learned this lesson. You passed both checks, on different days.'
      : now.stage === 'due' ? later ? 'Get three new questions right and the lesson counts as learned.' : 'The questions for your later check are awaiting review, so it is not offered yet.'
        : now.stage === 'waiting' ? `Quick check passed. A new check opens on ${day(now.from)}.`
          : result.answered ? `${result.right} of ${result.total} right so far. Get all three right, then pass a new check on a later day.`
            : 'The lesson counts as learned when you pass these three questions, then a new check on a later day.'

  return <Glossary.Provider value={data.glossary}><div className="page lesson guided">
    <p><button className="link" onClick={() => go('lessons')}>All lessons</button></p>
    <h1>{l.title}</h1>
    <p className="soft">{area.name}, {area.weight}% of the exam. Task {l.task}{task && `: ${task.name}`}</p>
    <p className="facts"><span>{now.stage === 'learned' ? 'Learned' : state === 'unread' ? 'Not read yet' : `Read on ${date(progress!.readAt!)}`}</span><button className="link" onClick={toCheck}>{open ? 'Go to your unfinished check' : 'Go to the check'}</button></p>
    {state === 'updated' && <p className="note"><b>Updated.</b> This lesson has been updated since you read it.</p>}
    {l.status !== 'verified' && <p className="note"><b className="bad">Unverified.</b> This lesson is awaiting review, so it is not in your study plan. Check facts against its sources before you rely on them.{l.review && ` Why: ${l.review.note}`}</p>}
    {needs.length > 0 && <p className="soft">Read first: {needs.map((n, i) => <span key={n.lessonId}>{i > 0 && ', '}<button className="link" onClick={() => go('lessons', n.lessonId)}>{n.title}</button></span>)}</p>}

    <div className="why"><Markdown text={l.why} /></div>
    <div className="idea"><p>{l.bigIdea}</p></div>
    {l.explain.map((b, i) => <section key={i}><h2>{b.heading}</h2><Markdown text={b.markdown} />
      {i === l.explain.length - 1 && <More show="Explain it more simply" hide="Hide the simpler version"><Markdown text={l.simpler} /></More>}</section>)}
    {l.picture && <section className="wide"><ExhibitImage exhibit={l.picture.exhibit} src={data.exhibits[l.picture.exhibit.file]} /><p className="caption">{l.picture.caption}</p></section>}
    <section><h2>Worked example</h2><div className="example"><Example x={l.example} /></div>
      <More show="Show another example" hide="Hide the other example"><Example x={l.another} /></More></section>
    <TryIt x={l.tryIt} />
    <section><h2>On the exam</h2>
      <dl className="exam">
        <div><dt>How it may be tested</dt><dd><InlineText text={l.exam.tested} /></dd></div>
        <div><dt>Clue words</dt><dd><ul>{l.exam.clues.map((c, i) => <li key={i}><InlineText text={c} /></li>)}</ul></dd></div>
        <div><dt>Common trap</dt><dd><InlineText text={l.exam.trap} /></dd></div>
        {l.exam.memorize && <div><dt>Memorize</dt><dd><InlineText text={l.exam.memorize} /></dd></div>}
        {l.exam.lookUp && <div><dt>Know how to look up</dt><dd><InlineText text={l.exam.lookUp} /></dd></div>}
      </dl>
      {l.editionNote && <><h3>Edition note</h3><Markdown text={l.editionNote} /></>}</section>

    <section className="confused">
      <button aria-pressed={confused} onClick={() => void flag()}>{confused ? 'Clear the flag' : 'Still confused'}</button>
      <div role="status">{confused && <>{needs.length > 0 ? <ul>{needs.map(n => <li key={n.lessonId}>Go back to <button className="link" onClick={() => go('lessons', n.lessonId)}>{n.title}</button>. {n.reason}</li>)}</ul> : <p>Open the simpler version above, then the second example.</p>}</>}</div></section>

    <section className="resume"><h2 ref={checkHeading} tabIndex={-1}>{openLater || now.stage === 'due' ? 'Later check' : 'Quick check'}</h2>
      {quick || open ? <p>{status}</p> : <p>The check for this lesson is awaiting review, so it is not offered yet.</p>}
      {!open && other && quick && <p className="soft">Starting this check ends your unfinished check for {other.title}. Answers you submitted are kept.</p>}
      <div className="actions">
        {open ? <button className="primary" onClick={() => resume('lesson')}>Resume the check</button>
          : due ? <button className="primary" onClick={() => begin(later!)}>Take the later check</button>
            : quick && <button className={now.stage === 'new' ? 'primary' : ''} onClick={() => begin(quick)}>{now.stage === 'new' ? 'Take the 3-question check' : 'Repeat the quick check'}</button>}
        <button onClick={() => void mark(state !== 'read')}>{state === 'read' ? 'Mark as unread' : state === 'updated' ? 'Mark the new version as read' : 'Mark as read'}</button>
        <div className="outcome"><span role="status">{saved}</span>{failed && <span role="alert" className="bad">{failed}</span>}</div></div>
    </section>

    <section><h2>Remember this</h2><ul>{l.takeaways.map((t, i) => <li key={i}><InlineText text={t} /></li>)}</ul></section>

    {(before || after) && <section className="steps" aria-label="Other lessons">
      {before && <button onClick={() => go('lessons', before.id)}>Previous: {before.title}</button>}
      {after && <button onClick={() => go('lessons', after.id)}>Next: {after.title}</button>}
    </section>}
    <LessonSources lesson={l} go={go} />
  </div></Glossary.Provider>
}
