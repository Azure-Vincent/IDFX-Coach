import { pageLabel } from './view'
import { useEffect, useRef, type ReactNode } from 'react'
import type { Question, SessionItem } from '../core/types'
import { letter } from './QuestionInput'
import './feedback.css'

export function Feedback({ question: q, item, last, onNext, children }: { question: Question; item: SessionItem; last: boolean; onNext: () => void; children?: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null)
  // Runs when an answer is graded. On resume, the question heading takes focus afterwards.
  useEffect(() => { heading.current?.focus() }, [])
  const r = item.response
  const targets = q.exhibit?.targets ?? []
  const rows: { key: string; name: string; text: string; right: boolean; chosen: boolean; yours?: string }[] =
    q.type === 'multiple_choice' ? (item.optionOrder ?? []).flatMap((id, i) => {
      const o = q.options!.find(x => x.id === id)
      return o ? [{ key: id, name: letter(i), text: o.rationale, right: id === q.answer.optionId, chosen: id === r.optionId }] : []
    })
      : q.type === 'hot_spot' ? targets.map(t => ({ key: t.id, name: t.label, text: t.rationale, right: t.id === q.answer.targetId, chosen: t.id === r.targetId }))
        : q.type === 'drag_place' ? targets.map(t => {
          const want = Object.entries(q.answer.placements!).find(([, at]) => at === t.id)?.[0]
          const label = q.exhibit!.tokens!.find(k => k.id === want)?.label
          return { key: t.id, name: `${t.label}: ${label ?? 'leave empty'}`, text: t.rationale, right: true, yours: r.placements?.[want ?? ''] === t.id ? '' : q.exhibit!.tokens!.find(k => r.placements?.[k.id] === t.id)?.label, chosen: want ? r.placements?.[want] === t.id : false }
        }) : []
  return <section className="feedback">
    <h2 ref={heading} tabIndex={-1} className={item.correct ? 'good' : 'bad'}>{item.correct ? 'Correct' : 'Not correct'}</h2>
    {!item.correct && item.confidence === 'certain' && <p>You were certain about this one, so it is worth a careful look.</p>}
    {q.type === 'fill_blank' && <p><b>Answer: {q.answer.value!.toLocaleString('en-US')} {q.answer.unit}</b></p>}
    <p>{q.explanation}</p>
    {q.steps && <ol>{q.steps.map(s => <li key={s}>{s}</li>)}</ol>}
    {rows.length > 0 && <dl>{rows.map(x => <div key={x.key}><dt>{x.name}{q.type !== 'drag_place' && x.right && <span className="good"> Right answer</span>}{x.chosen && <span className={x.right ? 'good' : 'bad'}>{q.type !== 'drag_place' && x.right ? ', ' : ' '}{q.type === 'drag_place' ? 'You placed this correctly' : x.right ? 'your choice' : 'Your choice'}</span>}{x.yours && <span className="bad"> You placed {x.yours} here</span>}</dt><dd>{x.text}</dd></div>)}</dl>}
    <h3>Source</h3>
    {q.sources.length ? <ul>{q.sources.map(s => <li key={s.title + s.page}>{s.title}{s.edition && `, ${s.edition}`}{s.page && `, ${pageLabel(s.page)}`}{s.url && <> <button className="link" onClick={() => void window.idfx.openSource(s.url!)}>Open in browser</button></>}</li>)}</ul> : <p>No source has been checked for this sample yet.</p>}
    {q.codeRefs?.map(c => <p key={c.section}>{c.code} {c.edition}, {c.section}: {c.statement}{!c.confirmedOn && ' Not yet confirmed in the exam edition.'}</p>)}
    <p className="soft">Question {q.id}, {q.status === 'verified' ? 'verified' : 'not verified'}</p>
    {children}
    <button className="primary" onClick={onNext}>{last ? 'Finish session' : 'Next question'}</button>
  </section>
}
