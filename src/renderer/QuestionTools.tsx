import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { REPORTS, editError, editOf } from '../core/edits'
import { parseNumber } from '../core/grade'
import type { Question, QuestionReport } from '../core/types'
import { letter } from './QuestionInput'
import './question-tools.css'

interface Props { question: Question; onQuestion: (q: Question) => void }
const FAILED = 'This was not saved. Another program may be using the progress file. Try again in a moment.'

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId()
  useEffect(() => { ref.current?.showModal() }, [])
  return <dialog ref={ref} className="tool" aria-labelledby={id} onClose={onClose}><h2 id={id}>{title}</h2>{children}</dialog>
}
/** Closing through the dialog itself returns focus to the button that opened it. */
const close = (e: { target: EventTarget }) => (e.target as HTMLElement).closest('dialog')?.close()

function Report({ question: q, onQuestion, onClose }: Props & { onClose: () => void }) {
  const [kind, setKind] = useState<QuestionReport['kind'] | undefined>(q.report?.kind), [note, setNote] = useState(q.report?.note ?? ''), [error, setError] = useState('')
  const save = async (form: HTMLFormElement) => {
    if (!kind) return setError('Choose what is wrong.')
    try { const now = await window.idfx.reportQuestion(q.id, { kind, note: note.trim() }); close({ target: form }); onQuestion(now) } catch { setError(FAILED) }
  }
  return <Dialog title={`Report a problem with ${q.id}`} onClose={onClose}>
    <form onSubmit={e => { e.preventDefault(); void save(e.currentTarget) }}>
      <p>The question stays out of your sessions and figures until you clear the report on the Practice screen. Reports stay on this computer.</p>
      <fieldset className="reasons"><legend>What is wrong?</legend>
        {REPORTS.map(([k, label]) => <label key={k}><input type="radio" name="kind" checked={kind === k} onChange={() => { setKind(k); setError('') }} />{label}</label>)}</fieldset>
      <label className="field">Notes, if you like<textarea rows={3} maxLength={2000} value={note} onChange={e => setNote(e.target.value)} /></label>
      <p role="alert" className="bad">{error}</p>
      <div className="actions"><button className="primary">Save report</button><button type="button" onClick={close}>Cancel</button></div>
    </form>
  </Dialog>
}

function Edit({ question: q, onQuestion, onClose }: Props & { onClose: () => void }) {
  const [e, setE] = useState(() => editOf(q)), [value, setValue] = useState(String(q.answer.value ?? '')), [error, setError] = useState('')
  const option = (i: number, part: { text?: string; rationale?: string }) => setE({ ...e, options: e.options!.map((o, j) => j === i ? { ...o, ...part } : o) })
  const save = async (form: HTMLFormElement) => {
    const edit = q.type === 'fill_blank' ? { ...e, value: parseNumber(value) ?? NaN } : e, wrong = editError(q, edit)
    if (wrong) return setError(wrong)
    try { const now = await window.idfx.editQuestion(q.id, edit); close({ target: form }); onQuestion(now) } catch { setError(FAILED) }
  }
  return <Dialog title={`Edit ${q.id}`} onClose={onClose}>
    <form onSubmit={ev => { ev.preventDefault(); void save(ev.currentTarget) }}>
      <p>You can restore the original at any time. An answer you already gave keeps its result.</p>
      <label className="field">Question<textarea rows={6} value={e.stem} onChange={x => setE({ ...e, stem: x.target.value })} /></label>
      {e.options?.map((o, i) => <fieldset key={o.id} className="option-edit"><legend>Option {letter(i)}</legend>
        <label className="pick"><input type="radio" name="right" checked={e.optionId === o.id} onChange={() => setE({ ...e, optionId: o.id })} />This is the right answer</label>
        <label className="field">Text<textarea rows={2} value={o.text} onChange={x => option(i, { text: x.target.value })} /></label>
        <label className="field">Why it is right or wrong<textarea rows={3} value={o.rationale} onChange={x => option(i, { rationale: x.target.value })} /></label></fieldset>)}
      {q.type === 'fill_blank' && <label className="field">Right answer{q.answer.unit && ` (${q.answer.unit})`}<input inputMode="decimal" value={value} onChange={x => setValue(x.target.value)} /></label>}
      {(q.type === 'hot_spot' || q.type === 'drag_place') && <p className="soft">The right locations on a drawing cannot be changed here. If they are wrong, report the question instead.</p>}
      <label className="field">Explanation<textarea rows={5} value={e.explanation} onChange={x => setE({ ...e, explanation: x.target.value })} /></label>
      <label className="pick"><input type="checkbox" checked={e.checked} onChange={x => setE({ ...e, checked: x.target.checked })} />I checked this version against its source</label>
      <p className="soft">Without this check, the question stays out of your sessions and figures.</p>
      <p role="alert" className="bad">{error}</p>
      <div className="actions"><button className="primary">Save changes</button><button type="button" onClick={close}>Cancel</button></div>
    </form>
  </Dialog>
}

/** Report and edit buttons. With `full`, also the buttons that undo them. */
export function QuestionTools({ question: q, onQuestion, full }: Props & { full?: boolean }) {
  const [open, setOpen] = useState<'report' | 'edit' | null>(null), [error, setError] = useState('')
  const undo = async (work: Promise<Question>) => { try { onQuestion(await work); setError('') } catch { setError(FAILED) } }
  const about = <span className="sr"> {q.id}</span>
  const props = { question: q, onQuestion, onClose: () => setOpen(null) }
  return <div className="tools">
    <button type="button" className="link" onClick={() => setOpen('report')}>{q.report ? 'Change report' : 'Report a problem'}{full && about}</button>
    <button type="button" className="link" onClick={() => setOpen('edit')}>Edit question{full && about}</button>
    {full && q.report && <button type="button" className="link" onClick={() => void undo(window.idfx.reportQuestion(q.id, null))}>Clear report{about}</button>}
    {full && q.edited && <button type="button" className="link" onClick={() => void undo(window.idfx.editQuestion(q.id, null))}>Restore original{about}</button>}
    {error && <p role="alert" className="bad">{error}</p>}
    {open === 'report' && <Report {...props} />}{open === 'edit' && <Edit {...props} />}
  </div>
}

/** Every question the learner reported or edited. */
export function ChangedQuestions({ questions, onQuestion }: { questions: Question[]; onQuestion: (q: Question) => void }) {
  const list = questions.filter(q => q.report || q.edited), heading = useRef<HTMLHeadingElement>(null), was = useRef(list.length)
  // Undoing the last change on a question removes its row, and with it the button that had focus.
  useEffect(() => { if (list.length < was.current) heading.current?.focus(); was.current = list.length }, [list.length])
  if (!list.length && !was.current) return null
  return <section className="changed"><h2 ref={heading} tabIndex={-1}>Questions you reported or edited</h2>
    {!list.length && <p>There are none now.</p>}
    <ul>{list.map(q => <li key={q.id}>
      <p><b>{q.id}</b> {q.stem.split('\n')[0]}</p>
      {q.report && <p>Reported: {REPORTS.find(([k]) => k === q.report!.kind)?.[1]}.{q.report.note && ` ${q.report.note}`}</p>}
      <p className="soft">{q.edited && 'Edited by you. '}{q.status === 'verified' ? 'It is in your sessions.' : 'It stays out of your sessions.'}</p>
      <QuestionTools question={q} onQuestion={onQuestion} full /></li>)}</ul>
  </section>
}
