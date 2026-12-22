import { useMemo, useRef, useState } from 'react'
import { buildSession, eligible, unfinished } from '../core/session'
import type { Filters, Mode } from '../core/types'
import type { ViewProps } from './view'
import './home.css'

export const TYPES: [Filters['types'][number], string][] = [
  ['multiple_choice', 'Multiple choice'], ['drag_place', 'Drag and place'], ['hot_spot', 'Hot spot'], ['fill_blank', 'Fill in the blank'], ['vignette', 'Vignette']]
const LEVELS: [number, string][] = [[1, 'Easier'], [2, 'Medium'], [3, 'Harder']]

const NO_FILTERS = { areas: [], types: [], difficulty: [] }

export function Home({ data, start, resume }: ViewProps) {
  const [mode, setMode] = useState<Extract<Mode, 'practice' | 'samples'>>('practice')
  const session = unfinished(data.sessions[mode])
  const [f, setF] = useState<Filters>({ ...NO_FILTERS, count: 10 })
  const filters = useRef<HTMLHeadingElement>(null), filtered = f.areas.length + f.types.length + f.difficulty.length > 0
  const available = useMemo(() => eligible(data.questions, mode, f).length, [data, mode, f])
  const verified = useMemo(() => eligible(data.questions, 'practice').length, [data])
  const toggle = <K extends 'areas' | 'types' | 'difficulty'>(key: K, value: Filters[K][number]) =>
    setF(o => ({ ...o, [key]: (o[key] as unknown[]).includes(value) ? (o[key] as unknown[]).filter(x => x !== value) : [...o[key], value] }))
  const group = <K extends 'areas' | 'types' | 'difficulty'>(legend: string, key: K, items: [Filters[K][number], string][]) => (
    <fieldset className="chips"><legend>{legend}</legend>
      <div>{items.map(([v, label]) => <label key={String(v)}><input type="checkbox" checked={(f[key] as unknown[]).includes(v)} onChange={() => toggle(key, v)} />{label}</label>)}</div>
    </fieldset>)
  const done = session?.items.filter(i => i.correct !== undefined).length ?? 0
  const saved = (m: typeof mode) => m !== mode && unfinished(data.sessions[m]) && ' Session in progress.'

  return (
    <div className="page practice-setup">
      <h1>Practice</h1>
      <fieldset className="modes"><legend>Question set</legend>
        <label><input type="radio" name="mode" checked={mode === 'practice'} onChange={() => setMode('practice')} /><span><b>Verified practice</b>{verified} questions checked against a source. The full bank comes in stage 4.{saved('practice')}</span></label>
        <label><input type="radio" name="mode" checked={mode === 'samples'} onChange={() => setMode('samples')} /><span><b>Stage 2 samples</b>Shows every question type. None are verified yet, so results stay out of your progress.{saved('samples')}</span></label>
      </fieldset>
      {session && <section className="resume"><h2>Session in progress</h2>
        <p>{done} of {session.items.length} answered. Your place and any unsent answer are saved.</p>
        <button className="primary" onClick={() => resume(mode)}>Resume session</button></section>}
      <section className={session ? 'new' : 'resume'}><h2>New session</h2>
        <p role="status">{!available ? 'No questions match. Clear a filter to continue.'
          : `${available} ${available === 1 ? 'question matches' : 'questions match'}${available < f.count ? ', so the session will be shorter' : ''}.`}</p>
        <div className="actions">
          <button className={session ? '' : 'primary'} disabled={!available} onClick={() => start(buildSession(data.questions, mode, f))}>{session ? 'Start new and discard saved session' : 'Start practice'}</button>
          <span className="count"><label htmlFor="count">Number of questions</label>
            <select id="count" value={f.count} onChange={e => setF({ ...f, count: Number(e.target.value) })}>{[5, 10, 20, 40].map(n => <option key={n}>{n}</option>)}</select></span>
        </div></section>
      <section className="filters">
        <div className="head"><h2 ref={filters} tabIndex={-1}>Filters</h2>
          {filtered && <button className="quiet" onClick={() => { setF(o => ({ ...o, ...NO_FILTERS })); filters.current?.focus() }}>Clear filters</button>}</div>
        <p className="soft">Leave a filter empty to include everything.</p>
        {group('Content area', 'areas', data.exam.areas.map(a => [a.id, a.name]))}
        {group('Question type', 'types', TYPES)}
        {group('Difficulty', 'difficulty', LEVELS)}
      </section>
    </div>
  )
}
