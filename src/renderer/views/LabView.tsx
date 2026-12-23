import { useEffect, useMemo, useRef, useState } from 'react'
import { parseNumber } from '../../core/grade'
import { isRight, openSkills, problem, randomValues, tidyValues, type Ask, type Given, type Problem, type Values } from '../../core/lab'
import type { CodeRef, LabSkillId } from '../../core/types'
import { Calculator } from '../Calculator'
import type { ViewProps } from '../view'
import './lab.css'

const shown = (a: Ask) => a.kind === 'choice' ? a.choices.find(c => c.id === a.answer)!.label : `${(Math.round(a.answer * 100) / 100).toLocaleString('en-US')} ${a.answer === 1 ? (a.unit === 'people' ? 'person' : a.unit.replace(/s$/, '')) : a.unit}`
const cite = (r: CodeRef) => `${r.code} ${r.edition}, ${/^\d/.test(r.section) ? `section ${r.section}` : r.section}`

export function LabView(p: ViewProps) {
  const { data, param, go } = p
  const lab = useMemo(() => ({ data: data.lab, cases: data.cases }), [data.lab, data.cases]), open = openSkills(lab)
  const skill = open.find(s => s === param) ?? open[0]
  const tally = (id: LabSkillId) => { const all = data.history.drills.filter(d => d.kind === 'lab' && d.item === id).slice(-10); return all.length ? `${all.filter(d => d.correct).length} of the last ${all.length} right` : 'Not tried yet' }
  if (!skill) return <div className="page lab"><h1>Code Lab</h1><p>Code Lab opens only when its code values are confirmed in the exam's edition. None are ready.</p></div>
  const locked = data.lab.skills.length - open.length
  return <div className="page lab">
    <h1>Code Lab</h1>
    <p>Pick a skill, change the numbers, and see each step. Every value is from the 2021 IBC or ICC A117.1-2017, the editions the exam uses.</p>
    <div className="lab-skills" role="group" aria-label="Skill">{data.lab.skills.filter(s => open.includes(s.id)).map(s =>
      <button key={s.id} aria-pressed={s.id === skill} onClick={() => go('lab', s.id)}><b>{s.title}</b><span>{tally(s.id)}</span></button>)}</div>
    {locked > 0 && <p className="soft">{locked} more {locked === 1 ? 'skill opens' : 'skills open'} when every value {locked === 1 ? 'it uses' : 'they use'} is confirmed.</p>}
    <Bench key={skill} {...p} skill={skill} lab={lab} />
  </div>
}

function Bench({ data, go, onHistory, skill, lab }: ViewProps & { skill: LabSkillId; lab: Parameters<typeof problem>[0] }) {
  const [values, setValues] = useState<Values>(() => randomValues(lab, skill))
  // Numbers as typed. They reach the problem only when they are in range.
  const [typed, setTyped] = useState<Record<string, string>>({})
  const [mine, setMine] = useState<Record<string, string>>({})
  const [result, setResult] = useState<Problem | null>(null)
  const [failed, setFailed] = useState(false)
  const [calc, setCalc] = useState(false), calcButton = useRef<HTMLButtonElement>(null)
  const heading = useRef<HTMLHeadingElement>(null), first = useRef<HTMLHeadingElement>(null), started = useRef(Date.now())
  const now = problem(lab, skill, values), info = data.lab.skills.find(s => s.id === skill)!
  useEffect(() => { if (result) heading.current?.focus() }, [result])

  const wrong = (g: Given) => {
    if (g.kind !== 'number' || typed[g.id] === undefined) return ''
    const x = parseNumber(typed[g.id])
    return x === null || !Number.isInteger(x) || x < g.min || x > g.max ? `Enter a whole number from ${g.min.toLocaleString('en-US')} to ${g.max.toLocaleString('en-US')}.` : ''
  }
  const bad = now.givens.some(wrong)
  const missing = now.asks.filter(a => a.kind === 'number' ? parseNumber(mine[a.id]) === null : !mine[a.id])
  // Another number makes another problem, so an earlier answer and its steps no longer hold.
  const set = (next: Values) => { setValues(next); setMine({}); setResult(null); setFailed(false); started.current = Date.now() }
  const change = (g: Given, raw: string) => {
    if (g.kind === 'choice') { const next = tidyValues(lab, skill, { ...values, [g.id]: raw }, values); setTyped({}); return set(next) }
    setTyped({ ...typed, [g.id]: raw })
    const x = parseNumber(raw)
    if (x !== null && Number.isInteger(x) && x >= g.min && x <= g.max) set(tidyValues(lab, skill, { ...values, [g.id]: x }, values))
    else { setMine({}); setResult(null) }
  }
  const renew = () => { setTyped({}); set(randomValues(lab, skill, values)); first.current?.focus() }
  const record = async (right: boolean) => {
    setFailed(false)
    try { onHistory(await window.idfx.saveDrill({ kind: 'lab', item: skill, correct: right, seconds: (Date.now() - started.current) / 1000 })) } catch { setFailed(true) }
  }
  const check = (e: React.FormEvent) => {
    e.preventDefault()
    if (bad || missing.length || result) return
    setResult(now)
    void record(now.asks.every(a => isRight(a, mine[a.id]!)))
  }
  const right = result?.asks.filter(a => isRight(a, mine[a.id]!)).length ?? 0, refs = result ? [...new Set(result.steps.flatMap(s => s.refs))] : []

  return <form className="bench" onSubmit={check} noValidate>
    <section><h2 ref={first} tabIndex={-1}>{info.title}</h2><p className="lab-case">{now.situation}</p>
      <div className="lab-fields">{now.givens.map(g => <p className="field" key={g.id}><label htmlFor={`given-${g.id}`}>{g.label}</label>
        {g.kind === 'choice' ? <select id={`given-${g.id}`} value={values[g.id]} onChange={e => change(g, e.target.value)}>{g.choices.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
          : <span><input id={`given-${g.id}`} inputMode="numeric" autoComplete="off" value={typed[g.id] ?? String(values[g.id])} aria-invalid={!!wrong(g)} aria-describedby={wrong(g) ? `bad-${g.id}` : undefined} onChange={e => change(g, e.target.value)} /> {g.unit}</span>}
        {wrong(g) && <span id={`bad-${g.id}`} className="bad small">{wrong(g)}</span>}</p>)}</div>
    </section>
    <section className="lab-answer"><h2>Your answer</h2>
      <div className="lab-fields">{now.asks.map(a => {
        const ok = result && isRight(a, mine[a.id]!), mark = result && <strong className={ok ? 'good' : 'bad'}>{ok ? 'Right' : `Wrong. The answer is ${shown(a)}`}</strong>
        return <p className="field" key={a.id}><label htmlFor={`ask-${a.id}`}>{a.label}</label>
          {a.kind === 'choice' ? <select id={`ask-${a.id}`} value={mine[a.id] ?? ''} disabled={!!result} onChange={e => setMine({ ...mine, [a.id]: e.target.value })}><option value="" disabled>Choose</option>{a.choices.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
            : <span><input id={`ask-${a.id}`} inputMode="decimal" autoComplete="off" readOnly={!!result} value={mine[a.id] ?? ''} aria-invalid={!!mine[a.id] && parseNumber(mine[a.id]) === null} aria-describedby={`hint-${a.id}`} onChange={e => setMine({ ...mine, [a.id]: e.target.value })} /> {a.unit}</span>}
          {a.kind === 'number' && !result && <span id={`hint-${a.id}`} className="soft small">{a.hint}</span>}{mark}</p>
      })}</div>
      <div className="actions">
        {!result && <button className="primary" disabled={bad || missing.length > 0}>Check</button>}
        <button type="button" className={result ? 'primary' : ''} onClick={renew}>New numbers</button>
        <button type="button" ref={calcButton} aria-expanded={calc} onClick={() => setCalc(!calc)}>Calculator</button>
      </div>
      <p className="soft" role="status">{result ? '' : bad ? 'Correct the marked number first.' : missing.length ? `Still to answer: ${missing.map(a => a.label.toLowerCase()).join(', ')}.` : 'Ready to check.'}</p>
    </section>
    {result && <section className="worked"><h2 ref={heading} tabIndex={-1} className={right === result.asks.length ? 'good' : 'bad'}>{right === result.asks.length ? 'Correct' : `${right} of ${result.asks.length} right`}</h2>
      {failed && <p role="alert" className="bad">This result was not saved. Another program may be using the progress file. <button type="button" className="link" onClick={() => void record(right === result.asks.length)}>Save it again</button></p>}
      <ol>{result.steps.map(s => <li key={s.text}>{s.text}{s.refs.length > 0 && <span className="soft small"> {s.refs.map(cite).join('; ')}</span>}</li>)}</ol>
      {result.note && <p className="note">{result.note}</p>}
      <details><summary>What the code says, and where it was checked</summary>
        <dl>{refs.map(r => <div key={cite(r)}><dt>{cite(r)}</dt><dd>{r.statement} <span className="soft">Checked in {r.confirmedIn!.split(', https')[0]}.</span></dd></div>)}</dl></details>
      {data.lessons.some(l => l.id === info.lesson && l.status === 'verified') && <p><button type="button" className="link" onClick={() => go('lessons', info.lesson)}>Read the lesson</button></p>}
    </section>}
    {calc && <Calculator onClose={() => { setCalc(false); calcButton.current?.focus() }} />}
  </form>
}
