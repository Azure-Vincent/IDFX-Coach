import { useEffect, useRef, type ReactNode } from 'react'
import type { Question, SessionItem } from '../core/types'
import { letter } from './QuestionInput'
import { SourceList } from './SourceList'
import './feedback.css'

interface Row { key: string; mark?: string; text: string; why: string; note?: string; bad?: boolean }

/** One option or location: its letter, its own text, what the learner did with it, and why. */
const Item = ({ row: { mark, text, why, note, bad } }: { row: Row }) => <div className={mark && 'lettered'}>
  <dt>{mark && <span>{mark}<span className="sr">. </span></span>}<span>{text}</span>{note && <span className={`said ${bad ? 'bad' : 'good'}`}><span className="sr">. </span>{note}</span>}</dt><dd>{why}</dd></div>

/**
 * Scrolls just far enough to read the result: down to the end of the explanation when it fits. The learner's own answer stays in view
 * (for a drawing, the words below it), unless that would leave the result less than half of the window.
 */
function reveal(result: HTMLElement, told: HTMLElement) {
  const edge = (el: Element | null) => el && getComputedStyle(el).position === 'sticky' ? el.getBoundingClientRect() : undefined
  const top = edge(document.querySelector('.practice .top'))?.bottom ?? 0, foot = edge(document.querySelector('.question .next'))?.top ?? innerHeight
  const head = result.getBoundingClientRect().top, mine = document.querySelector('.option:has(:checked), .fill, .question > .say, .drag .enlarge')
  const own = mine ? mine.getBoundingClientRect().top - top - 12 : 0
  window.scrollBy(0, Math.max(0, Math.min(told.getBoundingClientRect().bottom + 16 - foot, head - top, Math.max(own, head - (top + foot) / 2))))
}

export function Feedback({ question: q, item, last, next, blank, onNext, tools, children }: { question: Question; item: SessionItem; last: boolean; /** Words for the button, in place of the usual ones */ next?: string; /** Not answered at all */ blank?: boolean; onNext: () => void; tools?: ReactNode; children?: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null)
  const told = useRef<HTMLParagraphElement>(null)
  // Runs when an answer is graded. On resume, the question heading takes focus and the page starts at its top afterwards.
  useEffect(() => { heading.current?.focus({ preventScroll: true }); reveal(heading.current!.parentElement!, told.current!) }, [])
  // Ctrl+Enter moves on from anywhere on the page. A held key is ignored, so one long press cannot skip the feedback.
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || !e.ctrlKey || document.querySelector('dialog[open]')) return
      e.preventDefault()
      if (!e.repeat) onNext()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [onNext])

  const r = item.response
  const e = q.exhibit
  // Multiple choice and hot spot have one right row. The learner's own miss comes first among the others.
  const all: (Row & { right: boolean; chosen: boolean })[] = q.type === 'multiple_choice'
    ? (item.optionOrder ?? []).flatMap((id, i) => {
      const o = q.options!.find(x => x.id === id)
      return o ? [{ key: id, mark: letter(i), text: o.text, why: o.rationale, right: id === q.answer.optionId, chosen: id === r.optionId }] : []
    })
    : q.type === 'hot_spot' ? e!.targets!.map(t => ({ key: t.id, text: t.label, why: t.rationale, right: t.id === q.answer.targetId, chosen: t.id === r.targetId })) : []
  const rows = all.map(x => x.chosen ? { ...x, note: 'Your choice', bad: !x.right } : x)
  const answer = rows.find(x => x.right)
  const others = rows.filter(x => !x.right).sort((a, b) => Number(b.chosen) - Number(a.chosen))
  const places: Row[] = q.type !== 'drag_place' ? [] : e!.targets!.map(t => {
    const name = (id?: string) => e!.tokens!.find(k => k.id === id)?.label
    const want = Object.keys(q.answer.placements!).find(k => q.answer.placements![k] === t.id)
    const put = Object.keys(r.placements ?? {}).find(k => r.placements![k] === t.id)
    return { key: t.id, text: `${t.label}: ${name(want) ?? 'leave empty'}`, why: t.rationale, bad: put !== want,
      note: put === want ? (want && 'You placed this correctly') : put ? `You placed ${name(put)} here` : 'You left this empty' }
  })
  const explanation = <p ref={told}>{q.explanation}</p>

  return <>
    <section className="feedback">
      <h2 ref={heading} tabIndex={-1} className={item.correct ? 'good' : 'bad'}>{item.correct ? 'Correct' : blank ? 'Not answered' : 'Not correct'}</h2>
      {!item.correct && item.confidence === 'certain' && <p>You were certain about this one, so it is worth a careful look.</p>}
      {answer && <><h3>Right answer</h3><dl className="key"><Item row={answer} /></dl>{explanation}</>}
      {q.type === 'fill_blank' && <><h3>Right answer</h3>
        <p className="figure">{q.answer.value!.toLocaleString('en-US')} {q.answer.unit}</p>
        {!item.correct && !blank && <p className="bad">You entered {r.text}</p>}{explanation}</>}
      {places.length > 0 && explanation}
      {q.steps && <><h3>Step by step</h3><ol>{q.steps.map(s => <li key={s}>{s}</li>)}</ol></>}
      {others.length > 0 && <><h3>{q.type === 'hot_spot' ? 'Why not the others' : 'Why not the other options'}</h3><dl>{others.map(x => <Item key={x.key} row={x} />)}</dl></>}
      {places.length > 0 && <><h3>What goes where</h3><dl>{places.map(x => <Item key={x.key} row={x} />)}</dl></>}
      {children}
      <div className="origin">
        <h3>Source</h3>
        {q.sources.length ? <SourceList sources={q.sources} /> : <p>No source has been checked for this question yet.</p>}
        {q.codeRefs?.map(c => <p key={c.section}>{c.code} {c.edition}, {/^\d/.test(c.section) ? `section ${c.section}` : c.section}: {c.statement}{!c.confirmedOn && <b> Not yet confirmed in the exam edition.</b>}</p>)}
        <p>Question {q.id}, {q.report ? 'reported by you' : q.edited ? (q.status === 'verified' ? 'edited and checked by you' : 'edited by you, not checked') : q.status === 'verified' ? 'verified' : 'not verified'}</p>
        {tools}
      </div>
    </section>
    {/* Outside the section, so that it stays at the foot of the window while the question above is read again. */}
    <div className="next">
      <button className="primary" aria-keyshortcuts="Control+Enter" onClick={onNext}>{next ?? (last ? 'Finish session' : 'Next question')}</button>
      <span className="soft small">or press Ctrl+Enter</span>
    </div>
  </>
}
