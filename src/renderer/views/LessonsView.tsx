import { useRef, useState } from 'react'
import { checkQuestions, checkResult, guidebookPages, lessonGroups, openCheck, readState } from '../../core/lessons'
import { sessionOf } from '../../core/session'
import { editionLabel } from '../../core/sources'
import type { Lesson } from '../../core/types'
import { ExhibitImage } from '../QuestionInput'
import { pageLabel, type ViewProps } from '../view'
import { Markdown } from './Markdown'
import './lessons.css'

export function LessonsView(props: ViewProps) {
  const { data, param } = props
  const groups = lessonGroups(data.lessons, data.exam)
  const all = groups.flatMap(g => g.lessons)
  const i = all.findIndex(l => l.id === param)
  if (all[i]) return <LessonPage key={param} {...props} lesson={all[i]} before={all[i - 1]} after={all[i + 1]} />
  return <LessonList {...props} groups={groups} />
}

const READ = { unread: 'Not read', read: 'Read', updated: 'Updated since you read it' }
const date = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' })

type Term = Lesson['keyTerms'][number]
/** Puts each key term with the section that uses it: the one that names it, else the one that shares most of the words of the term and its meaning. */
function termsBySection(l: Lesson): Term[][] {
  const plain = (s: string) => s.toLowerCase().replaceAll('-', ' ')
  const texts = l.body.map(b => plain(`${b.heading} ${b.markdown}`))
  const out: Term[][] = l.body.map(() => [])
  for (const k of l.keyTerms) {
    const name = plain(k.term.replace(/\s*\(.*\)/, ''))
    // Word beginnings match other forms of a word. A word counts for more when few sections have it.
    const share = (words: string, text: string) => [...new Set(words.match(/[a-z]{3,}/g) ?? [])].map(w => ` ${w.slice(0, 6)}`)
      .reduce((sum, w) => sum + (text.includes(w) ? 1 / texts.filter(t => t.includes(w)).length : 0), 0)
    const score = texts.map(t => t.includes(`**${name}`) ? 100 : t.includes(name) ? 99 : 2 * share(name, t) + share(plain(k.meaning), t))
    out[score.indexOf(Math.max(...score))]!.push(k)
  }
  return out
}

/** One row for each source. Guidebook entries that differ only in their pages are joined. */
function sourceRows(l: Lesson) {
  const rows: (Lesson['sources'][number] & { pages: ReturnType<typeof guidebookPages> })[] = []
  for (const s of l.sources) {
    const pages = s.id === 'CG' ? guidebookPages(s.page) : []
    const same = pages.length ? rows.find(r => r.pages.length && r.title === s.title && r.edition === s.edition && r.url === s.url) : undefined
    if (same) same.pages.push(...pages.filter(p => !same.pages.some(x => x.label === p.label)))
    else rows.push({ ...s, pages })
  }
  rows.forEach(r => r.pages.sort((a, b) => a.first - b.first))
  return rows
}

function LessonList({ data, param, go, groups }: ViewProps & { groups: ReturnType<typeof lessonGroups> }) {
  const all = groups.flatMap(g => g.lessons)
  const read = all.filter(l => readState(l, data.history.lessons[l.id]) === 'read').length
  const passed = all.filter(l => checkResult(l, data.history.attempts).passed).length
  const next = all.find(l => readState(l, data.history.lessons[l.id]) !== 'read')
  return <div className="page lessons"><h1>Lessons</h1>
    {param && <p role="status">That lesson is no longer available. Choose another below.</p>}
    {all.length
      ? <p>{read} of {all.length} read. {passed} of {all.length} checks with all three right. The percentages show how much of the exam each area makes up.</p>
      : <p>No lessons are installed yet. They arrive with an app update. Until then, use Practice to try the sample questions.</p>}
    {next && <section className="resume" aria-labelledby="next-lesson"><h2 id="next-lesson">{read ? 'Next lesson' : 'First lesson'}</h2>
      <p>{next.title}, {next.minutes} min</p><button className="primary" onClick={() => go('lessons', next.id)}>{read ? 'Open the next lesson' : 'Open the first lesson'}</button></section>}
    {all.length > 0 && groups.map(({ area, lessons }) => <section key={area.id} aria-labelledby={`area-${area.id}`}>
      <h2 id={`area-${area.id}`}>{area.name} <span className="soft">{area.weight}% of the exam</span></h2>
      {lessons.length ? <ul>{lessons.map(l => {
        const c = checkResult(l, data.history.attempts)
        const state = readState(l, data.history.lessons[l.id])
        return <li key={l.id}>
          <div><button className="link" onClick={() => go('lessons', l.id)}>{l.title}</button>{l.status !== 'verified' && <span className="bad"> Unverified</span>}</div>
          <span>{l.minutes} min</span>
          <span className={state === 'read' ? 'good' : state === 'updated' ? 'bad' : 'soft'}>{READ[state]}</span>
          <span className={c.passed ? 'good' : 'soft'}>{openCheck(l, data.sessions.lesson) ? 'Check in progress' : checkQuestions(l, data.questions) || c.answered ? c.answered ? `Check: ${c.right} of ${c.total} right` : 'Check not taken' : 'Check awaiting review'}</span>
        </li>
      })}</ul> : <p className="soft">No lessons in this area yet.</p>}
    </section>)}
  </div>
}

function LessonPage({ data, go, start, resume, onHistory, lesson: l, before, after }: ViewProps & { lesson: Lesson; before?: Lesson; after?: Lesson }) {
  const [saved, setSaved] = useState('')
  const [failed, setFailed] = useState('')
  // Which source the message belongs to, so it appears beside the button that was pressed.
  const [pdf, setPdf] = useState<{ source: number; message: string } | null>(null)
  const checkHeading = useRef<HTMLHeadingElement>(null)
  const area = data.exam.areas.find(a => a.id === l.area)!
  const task = area.tasks.find(t => t.id === l.task)
  const progress = data.history.lessons[l.id]
  const state = readState(l, progress)
  const check = checkQuestions(l, data.questions)
  const result = checkResult(l, data.history.attempts)
  const open = openCheck(l, data.sessions.lesson)
  const other = data.sessions.lesson && data.lessons.find(x => x.id !== l.id && openCheck(x, data.sessions.lesson))

  const mark = async (read: boolean) => {
    setSaved(''); setFailed('')
    try { onHistory(await window.idfx.markLessonRead(l.id, l.revision, read)); setSaved(read ? 'Marked as read.' : 'Marked as unread.') }
    catch { setFailed('That was not saved. Another program may be using the progress file. Try again in a moment.') }
  }
  const openPages = async (source: number, page: number) => {
    setPdf(null)
    const message = await window.idfx.openGuidebook(page).catch(() => 'The PDF could not be opened.')
    if (message) setPdf({ source, message })
  }

  const terms = termsBySection(l)
  const toCheck = () => { checkHeading.current?.scrollIntoView(); checkHeading.current?.focus({ preventScroll: true }) }

  return <div className="page lesson">
    <p><button className="link" onClick={() => go('lessons')}>All lessons</button></p>
    <h1>{l.title}</h1>
    <p className="soft">{area.name}, {area.weight}% of the exam. Task {l.task}{task && `: ${task.name}`}</p>
    <p className="facts"><span>{l.minutes} min</span><span>{state === 'unread' ? 'Not read yet' : `Read on ${date(progress!.readAt!)}`}</span><button className="link" onClick={toCheck}>{open ? 'Go to your unfinished check' : 'Go to the check'}</button></p>
    {state === 'updated' && <p className="note"><b>Updated.</b> This lesson has been updated since you read it.</p>}
    {l.status !== 'verified' && <p className="note"><b className="bad">Unverified.</b> This lesson is awaiting review. Check facts against its sources before you rely on them.</p>}

    {l.body.map((b, i) => <section key={i}><h2>{b.heading}</h2>
      {terms[i]!.length > 0 && <aside className="terms" aria-label={`Key terms: ${b.heading}`}><p className="soft">Key {terms[i]!.length > 1 ? 'terms' : 'term'}</p>
        <dl>{terms[i]!.map(k => <div key={k.term}><dt>{k.term}</dt><dd>{k.meaning}</dd></div>)}</dl></aside>}
      <Markdown text={b.markdown} /></section>)}
    {l.diagram && <section className="wide"><h2>Diagram</h2><ExhibitImage exhibit={l.diagram} src={data.exhibits[l.diagram.file]} /></section>}
    <section className="example"><h2>Worked example</h2>
      <Markdown text={l.workedExample.situation} />
      <ol>{l.workedExample.steps.map((s, i) => <li key={i}><Markdown text={s} /></li>)}</ol>
      <h3>Result</h3><Markdown text={l.workedExample.result} /></section>
    <section><h2>Common trap</h2><Markdown text={l.commonTrap} /></section>
    {l.editionNote && <section><h2>Edition note</h2><Markdown text={l.editionNote} /></section>}

    {!!l.codeRefs?.length && <section><h2>Code references</h2><ul className="rows">{l.codeRefs.map((c, i) => <li key={i}>
      <b>{c.code} {c.edition}, {c.section}</b><br />{c.statement}{' '}
      {c.confirmedOn ? <span className="good">Confirmed on {date(`${c.confirmedOn}T12:00`)}.</span> : <span className="bad">Not confirmed in this edition. Read the value from the code text itself.</span>}
      {c.confirmedOn && c.confirmedIn?.startsWith('https://') && <> <button className="link" aria-label={`Open in browser: ${c.code} ${c.section}`} onClick={() => void window.idfx.openSource(c.confirmedIn!)}>Open in browser</button></>}
    </li>)}</ul></section>}

    <section className="resume"><h2 ref={checkHeading} tabIndex={-1}>Check yourself</h2>
      {!check ? <p>The check for this lesson is awaiting review, so it is not offered yet.</p> : <>
        <p>{open ? `You have a check in progress, on question ${open.index + 1} of ${open.items.length}.`
          : result.answered ? `${result.right} of ${result.total} right, based on your latest check answer to each question${result.answered < result.total ? `. You have answered ${result.answered}` : ''}.`
            : 'Three questions that apply this lesson to a new situation.'}</p>
        {!open && other && <p className="soft">Starting this check ends your unfinished check for {other.title}. Answers you submitted are kept.</p>}</>}
      <div className="actions">
        {check && <button className="primary" onClick={() => open ? resume('lesson') : start(sessionOf(check, 'lesson', { lessonId: l.id }))}>{open ? 'Resume the check' : 'Take the 3-question check'}</button>}
        <button onClick={() => void mark(state !== 'read')}>{state === 'read' ? 'Mark as unread' : state === 'updated' ? 'Mark the new version as read' : 'Mark as read'}</button>
        <div className="outcome"><span role="status">{saved}</span>{failed && <span role="alert" className="bad">{failed}</span>}</div></div>
    </section>

    {(before || after) && <section className="steps" aria-label="Other lessons">
      {before && <button onClick={() => go('lessons', before.id)}>Previous: {before.title}</button>}
      {after && <button onClick={() => go('lessons', after.id)}>Next: {after.title}</button>}
    </section>}

    <section><h2>Sources</h2><ul className="rows">{sourceRows(l).map((s, i) => <li key={i}>
      {s.title}{s.edition && `, ${editionLabel(s.edition)}`}{s.page && !s.pages.length && `, ${pageLabel(s.page)}`}
      {s.url?.startsWith('https://') && <> <button className="link" aria-label={`Open in browser: ${s.title}`} onClick={() => void window.idfx.openSource(s.url!)}>Open in browser</button></>}
      {s.pages.length > 0 && <>
        <div className="pages"><span>Open my PDF at</span>{s.pages.map(p => <button key={p.label} aria-label={`Open my PDF at p. ${p.label}`} onClick={() => void openPages(i, p.first)}>p. {p.label}</button>)}</div>
        <div role="status" className="reply">{pdf?.source === i && <><span className="bad">{pdf.message}</span> <button className="link" onClick={() => go('settings')}>Go to Settings</button></>}</div></>}
    </li>)}</ul></section>
  </div>
}
