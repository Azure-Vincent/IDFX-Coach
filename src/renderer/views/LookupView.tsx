import { useEffect, useMemo, useRef, useState } from 'react'
import { chapterOf, judge, lookupRound, median, type Pick } from '../../core/lookup'
import type { BookId, LookupTask } from '../../core/types'
import { SourceList } from '../SourceList'
import type { ViewProps } from '../view'
import './lookup.css'

const TARGETS: [number, string][] = [[30, '30 seconds'], [45, '45 seconds'], [60, '60 seconds'], [90, '90 seconds']]
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
interface Done { task: LookupTask; seconds: number; right: boolean }

export function LookupView(p: ViewProps) {
  const { data } = p, tasks = useMemo(() => data.lookups.filter(t => t.status === 'verified'), [data.lookups])
  const [target, setTarget] = useState(45)
  const [round, setRound] = useState<LookupTask[] | null>(null)
  const [done, setDone] = useState<Done[]>([])
  const top = useRef<HTMLHeadingElement>(null), moved = useRef(false)
  useEffect(() => { if (moved.current) { top.current?.focus(); window.scrollTo(0, 0) } }, [round, done.length])
  const begin = () => { moved.current = true; setDone([]); setRound(lookupRound(tasks, data.history.drills)) }
  const task = round?.[done.length]
  if (task) return <Search key={task.id} {...p} task={task} number={done.length + 1} of={round.length} target={target} top={top} onStop={() => { setRound(null); setDone([]) }} onNext={d => setDone([...done, d])} />

  const past = data.history.drills.filter(d => d.kind === 'lookup').slice(-20)
  if (round) {
    const right = done.filter(d => d.right), fast = right.filter(d => d.seconds <= target)
    return <div className="page looker"><h1 ref={top} tabIndex={-1}>Round complete</h1>
      <p className="big">{right.length} of {done.length} found, {fast.length} within {target} seconds</p>
      <p>Your middle time was {Math.round(median(done.map(d => d.seconds)))} seconds.{right.length < done.length && ' The ones you missed come first in your next round.'}</p>
      <div className="scroll" tabIndex={0} role="region" aria-label="Results"><table><thead><tr><th scope="col">Find</th><th scope="col">Right section</th><th scope="col">Result</th></tr></thead>
        <tbody>{done.map(d => <tr key={d.task.id}><th scope="row">{d.task.prompt}</th><td>{d.task.book} {d.task.section}</td><td><span className={d.right ? 'good' : 'bad'}>{d.right ? 'Found' : 'Missed'}</span> in {clock(d.seconds)}</td></tr>)}</tbody></table></div>
      <div className="actions"><button className="primary" onClick={begin}>Start another round</button><button onClick={() => { setRound(null); setDone([]) }}>Back to Code Lookup</button></div></div>
  }
  const count = data.books.flatMap(b => b.chapters.flatMap(c => c.sections)).length
  return <div className="page looker"><h1 ref={top} tabIndex={-1}>Code Lookup</h1>
    <p>The exam supplies code text, so finding the right place quickly is a skill of its own. Read what a project needs, then choose the code, the chapter and the section before the time runs out.</p>
    <section className="resume"><h2>New round</h2>
      <p>{Math.min(8, tasks.length)} of {tasks.length} tasks. Missed ones come first, then new ones.</p>
      <div className="actions"><button className="primary" disabled={!tasks.length} onClick={begin}>Start round</button>
        <span className="pace"><label htmlFor="pace">Time for each</label><select id="pace" value={target} onChange={e => setTarget(Number(e.target.value))}>{TARGETS.map(([s, l]) => <option key={s} value={s}>{l}</option>)}</select></span></div></section>
    {past.length > 0 && <p>{past.length === 1 ? 'Your last task was' : `Of your last ${past.length} tasks, ${past.filter(d => d.correct).length} were`} {past.length === 1 ? (past[0]!.correct ? 'found' : 'missed') : 'found'}, with a middle time of {Math.round(median(past.map(d => d.seconds)))} seconds.</p>}
    <h2>What you search</h2>
    <p>These are the {count} sections on CIDQ's published list for the exam. You can read them on ICC's own free viewer, which opens in your browser. IDFX Coach itself stays offline and holds no code text.</p>
    <ul className="kinds">{data.books.map(b => <li key={b.id}><div><h3>{b.id} {b.edition}</h3><p>{b.name}</p></div><button onClick={() => void window.idfx.openSource(b.url)} aria-label={`Open in browser: ${b.id} ${b.edition}`}>Open in browser</button></li>)}</ul>
    <p className="soft">Not on the list, and so taught as ideas only: the National Electrical Code, the Life Safety Code, the existing building code and the ADA Standards.</p>
  </div>
}

function Search({ data, onHistory, task: t, number, of, target, top, onStop, onNext }: ViewProps & { task: LookupTask; number: number; of: number; target: number; top: React.RefObject<HTMLHeadingElement | null>; onStop: () => void; onNext: (d: Done) => void }) {
  const [pick, setPick] = useState<Pick>({}), [seconds, setSeconds] = useState(0), [checked, setChecked] = useState(false), [failed, setFailed] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (checked) return
    const i = setInterval(() => { if (!document.hidden) setSeconds(s => s + 1) }, 1000)
    return () => clearInterval(i)
  }, [checked])
  useEffect(() => { if (checked) heading.current?.focus() }, [checked])
  const books = data.books, book = books.find(b => b.id === pick.book), chapter = book?.chapters.find(c => c.id === pick.chapter)
  const how = judge(books, t, pick), right = how === 'right', key = books.find(b => b.id === t.book)!, home = chapterOf(books, t.book, t.section)!, section = home.sections.find(s => s.id === t.section)!
  const near = checked && !right ? t.near.find(n => n.book === pick.book && n.section === pick.section) : undefined
  const record = async () => { setFailed(false); try { onHistory(await window.idfx.saveDrill({ kind: 'lookup', item: t.id, correct: right, seconds })) } catch { setFailed(true) } }
  const check = (e: React.FormEvent) => { e.preventDefault(); if (!pick.section || checked) return; setChecked(true); void record() }
  const group = (legend: string, name: string, items: { id: string; label: string; more?: string }[], value: string | undefined, on: (id: string) => void) =>
    <fieldset className="shelf"><legend>{legend}</legend><div>{items.map(i => <label key={i.id}><input type="radio" name={name} checked={value === i.id} onChange={() => on(i.id)} /><span><b>{i.label}</b>{i.more && ` ${i.more}`}</span></label>)}</div></fieldset>

  return <div className="looker search">
    <header className="top"><span className="count">Task {number} of {of}</span>
      {!data.settings.hideTimer && <span className={seconds > target && !checked ? 'time late' : 'time'} role="timer" aria-label={`${clock(seconds)} used of ${clock(target)}`}>{clock(seconds)} of {clock(target)}</span>}
      <button onClick={onStop}>End round</button></header>
    <form className="page" onSubmit={check}>
      <h1 className="stem" ref={top} tabIndex={-1}>{t.prompt}</h1>
      <p className="sr" role="status">{seconds === target && !checked ? 'Time is up. You can still answer.' : ''}</p>
      {!checked && <div className="shelves">
        {group('1. Code', 'book', books.map(b => ({ id: b.id, label: `${b.id} ${b.edition}`, more: b.id === 'A117.1' ? 'Accessible Buildings' : b.name.replace('International ', '').replace(' Code', '') })), pick.book, id => setPick({ book: id as BookId }))}
        {book ? group('2. Chapter', 'chapter', book.chapters.map(c => ({ id: c.id, label: c.id, more: c.title })), pick.chapter, id => setPick({ book: pick.book, chapter: id })) : <p className="soft shelf">2. Chapter: choose a code first.</p>}
        {chapter ? (chapter.sections.length ? group('3. Section', 'section', chapter.sections.map(s => ({ id: s.id, label: s.id, more: s.title })), pick.section, id => setPick({ ...pick, section: id })) : <p className="soft shelf">This chapter has no sections on the list. Choose another.</p>) : <p className="soft shelf">3. Section: choose a chapter first.</p>}
      </div>}
      {!checked ? <div className="actions"><button className="primary" disabled={!pick.section}>Check</button><span className="soft">{pick.section ? '' : 'Choose a section to continue.'}</span></div>
        : <section className="found"><h2 ref={heading} tabIndex={-1} className={right ? 'good' : 'bad'}>{right ? (seconds <= target ? 'Found in time' : 'Found, but over your time') : how === 'chapter' ? 'Right chapter, wrong section' : how === 'book' ? 'Right code, wrong chapter' : 'Wrong code'}</h2>
          {failed && <p role="alert" className="bad">This result was not saved. Another program may be using the progress file. <button type="button" className="link" onClick={() => void record()}>Save it again</button></p>}
          <p className="path"><b>{key.id} {key.edition}</b>, chapter {home.id} {home.title}, <b>section {section.id} {section.title}</b></p>
          <p>{t.why}</p>
          {!right && <p><b>Your choice, {pick.book} {pick.section} {chapter?.sections.find(s => s.id === pick.section)?.title}:</b> {near?.why ?? 'that section covers something else.'}</p>}
          <p>Words to search for: {t.words.map((w, i) => <span key={w}>{i > 0 && ', '}<b>{w}</b></span>)}.</p>
          <div className="actions"><button className="primary" type="button" onClick={() => onNext({ task: t, seconds, right })}>{number === of ? 'See results' : 'Next task'}</button>
            <button type="button" onClick={() => void window.idfx.openSource(home.url ?? key.url)}>Open {key.id} in browser</button></div>
          <p className="soft small">{home.url ? 'This opens the chapter' : `This opens the start of the ${key.id}, where you choose the chapter`} on ICC's free viewer.</p>
          <details><summary>Close calls, and the source</summary><dl>{t.near.map(n => <div key={n.book + n.section}><dt>{n.book} {n.section} {chapterOf(books, n.book, n.section)?.sections.find(s => s.id === n.section)?.title}</dt><dd>{n.why}</dd></div>)}</dl><SourceList sources={t.sources} /></details>
        </section>}
    </form>
  </div>
}
