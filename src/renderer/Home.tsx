import { useMemo, useRef, useState } from 'react'
import { wallPlans } from '../core/topics'
import { buildSession, eligible, sessionOf, unfinished } from '../core/session'
import type { Filters } from '../core/types'
import { ChangedQuestions } from './QuestionTools'
import type { ViewProps } from './view'
import './home.css'

export const TYPES: [Filters['types'][number], string][] = [
  ['multiple_choice', 'Multiple choice'], ['drag_place', 'Drag and place'], ['hot_spot', 'Hot spot'], ['fill_blank', 'Fill in the blank'], ['vignette', 'Vignette']]
const LEVELS: [number, string][] = [[1, 'Easier'], [2, 'Medium'], [3, 'Harder']]

const WALL_LESSON = 'L-SP.1.10'
const NO_FILTERS = { areas: [], types: [], difficulty: [] }

export function Home({ data, go, start, resume, onQuestion }: ViewProps) {
  const session = unfinished(data.sessions.practice)
  const [f, setF] = useState<Filters>({ ...NO_FILTERS, count: 10 })
  const filters = useRef<HTMLHeadingElement>(null), filtered = f.areas.length + f.types.length + f.difficulty.length > 0
  const fit = useMemo(() => eligible(data.questions, f), [data.questions, f]), available = fit.length
  const together = available > f.count && fit.some(q => q.vignetteId)
  const verified = useMemo(() => eligible(data.questions).length, [data.questions])
  const toggle = <K extends 'areas' | 'types' | 'difficulty'>(key: K, value: Filters[K][number]) =>
    setF(o => ({ ...o, [key]: (o[key] as unknown[]).includes(value) ? (o[key] as unknown[]).filter(x => x !== value) : [...o[key], value] }))
  const group = <K extends 'areas' | 'types' | 'difficulty'>(legend: string, key: K, items: [Filters[K][number], string][]) => (
    <fieldset className="chips"><legend>{legend}</legend>
      <div>{items.map(([v, label]) => <label key={String(v)}><input type="checkbox" checked={(f[key] as unknown[]).includes(v)} onChange={() => toggle(key, v)} />{label}</label>)}</div>
    </fieldset>)
  const walls = useMemo(() => wallPlans(data.questions, data.history), [data.questions, data.history])
  const done = session?.items.filter(i => i.correct !== undefined).length ?? 0

  return (
    <div className="page practice-setup">
      <h1>Practice</h1>
      <p>{verified} practice questions, each checked against a named source. The questions for mock exams are kept apart, so they stay new to you.</p>
      {session && <section className="resume"><h2>Session in progress</h2>
        <p>{done} of {session.items.length} answered. Your place and any unsent answer are saved.</p>
        <button className="primary" onClick={() => resume('practice')}>Resume session</button></section>}
      <section className={session ? 'new' : 'resume'}><h2>New session</h2>
        <p role="status">{!available ? 'No questions match. Clear a filter to continue.'
          : `${available} ${available === 1 ? 'question matches' : 'questions match'}${available < f.count ? ', so the session will be shorter' : ''}.${together ? ' Scenario questions stay together, so a session can run a few over.' : ''}`}</p>
        <div className="actions">
          <button className={session ? '' : 'primary'} disabled={!available} onClick={() => start(buildSession(data.questions, 'practice', f))}>{session ? 'Start new and discard saved session' : 'Start practice'}</button>
          <span className="count"><label htmlFor="count">Number of questions</label>
            <select id="count" value={f.count} onChange={e => setF({ ...f, count: Number(e.target.value) })}>{[5, 10, 20, 40].map(n => <option key={n}>{n}</option>)}</select></span>
        </div></section>
      {walls.length > 0 && <section className="topic"><h2>Which walls come out?</h2>
        <p>Floor plans with one task: find the walls to take down so that the client gets the space they need. {walls.length} plans in this set, new and missed ones first, from easier to harder.</p>
        <div className="actions"><button onClick={() => start(sessionOf(walls, 'practice'))}>{session ? 'Practice wall plans and discard saved session' : 'Practice wall plans'}</button>
          {data.lessons.some(l => l.id === WALL_LESSON && l.status === 'verified') && <button className="link" onClick={() => go('lessons', WALL_LESSON)}>Read the lesson first</button>}</div></section>}
      <section className="filters">
        <div className="head"><h2 ref={filters} tabIndex={-1}>Filters</h2>
          {filtered && <button className="quiet" onClick={() => { setF(o => ({ ...o, ...NO_FILTERS })); filters.current?.focus() }}>Clear filters</button>}</div>
        <p className="soft">Leave a filter empty to include everything.</p>
        {group('Content area', 'areas', data.exam.areas.map(a => [a.id, a.name]))}
        {group('Question type', 'types', TYPES)}
        {group('Difficulty', 'difficulty', LEVELS)}
      </section>
      <ChangedQuestions questions={data.questions} onQuestion={onQuestion} />
    </div>
  )
}
