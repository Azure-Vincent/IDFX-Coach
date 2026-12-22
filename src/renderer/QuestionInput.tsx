import { useRef, useState } from 'react'
import { parseNumber, place } from '../core/grade'
import type { Exhibit, Question, Response, SessionItem, Target } from '../core/types'
import './question-input.css'

export const letter = (i: number) => String.fromCharCode(65 + i)

export function ExhibitImage({ exhibit, src, children }: { exhibit: Exhibit; src?: string; children?: React.ReactNode }) {
  const big = useRef<HTMLDialogElement>(null)
  return <>
    <div className="pan" role="region" aria-label="Drawing" tabIndex={0}><div className="exhibit" style={{ aspectRatio: `${exhibit.width} / ${exhibit.height}` }}><img src={src} alt={exhibit.alt} draggable={false} />{children}</div></div>
    <p><button type="button" onClick={() => big.current?.showModal()}>Enlarge drawing</button></p>
    <dialog ref={big} aria-label="Enlarged drawing">
      <form method="dialog"><button autoFocus>Close</button></form>
      <div className="exhibit" style={{ aspectRatio: `${exhibit.width} / ${exhibit.height}` }}><img src={src} alt={exhibit.alt} />
        {exhibit.targets?.map(t => <span key={t.id} className="zone" style={at(exhibit, t)} aria-hidden="true">{t.id}</span>)}</div>
    </dialog>
  </>
}
const at = (e: Exhibit, t: Target) => ({
  left: `${t.shape.x / e.width * 100}%`, top: `${t.shape.y / e.height * 100}%`, width: `${t.shape.w / e.width * 100}%`, height: `${t.shape.h / e.height * 100}%` })

interface Props { question: Question; item: SessionItem; src?: string; locked: boolean; onChange: (r: Response) => void }

export function QuestionInput({ question: q, item, src, locked, onChange }: Props) {
  const r = item.response
  const mark = (right: boolean, chosen: boolean) => locked && item.correct !== undefined ? (right ? ' right' : chosen ? ' wrong' : '') : ''

  if (q.type === 'multiple_choice') {
    const options = (item.optionOrder ?? []).flatMap(id => q.options!.find(o => o.id === id) ?? [])
    return <>{q.exhibit && <ExhibitImage exhibit={q.exhibit} src={src} />}
      <fieldset className="options" disabled={locked}><legend className="sr">Answer options</legend>
        {options.map((o, i) => <label key={o.id} className={`option${mark(o.id === q.answer.optionId, o.id === r.optionId)}`}>
          <input type="radio" name={q.id} checked={r.optionId === o.id} onChange={() => onChange({ optionId: o.id })} /><b>{letter(i)}</b><span>{o.text}</span></label>)}
      </fieldset></>
  }

  if (q.type === 'fill_blank') {
    const bad = !!r.text && parseNumber(r.text) === null
    return <>{q.exhibit && <ExhibitImage exhibit={q.exhibit} src={src} />}
      <div className="fill"><label htmlFor="fill">Your answer</label>
        <div><input id="fill" inputMode="decimal" autoComplete="off" readOnly={locked} value={r.text ?? ''} aria-describedby="round" aria-invalid={bad} onChange={e => onChange({ text: e.target.value })} /> <span>{q.answer.unit}</span></div>
        <p id="round" className="soft">{q.answer.rounding}</p>
        {bad && <p className="bad" role="status">Enter digits only, such as 1,250 or 12.5.</p>}</div></>
  }

  const e = q.exhibit!
  if (q.type === 'hot_spot') return <>
    <ExhibitImage exhibit={e} src={src}>{e.targets!.map(t =>
      <button key={t.id} type="button" className={`zone${mark(t.id === q.answer.targetId, t.id === r.targetId)}`} style={at(e, t)} aria-pressed={r.targetId === t.id} aria-label={t.label} disabled={locked}
        onClick={() => onChange({ targetId: t.id })}><span aria-hidden="true">{t.id}</span></button>)}</ExhibitImage>
    <p role="status">{r.targetId ? `${e.targets!.find(t => t.id === r.targetId)?.label} selected.` : 'Select one zone. With the keyboard, press Tab to move and Enter to select.'}</p></>

  return <DragPlace q={q} exhibit={e} src={src} locked={locked} mark={mark} placed={r.placements ?? {}} onChange={p => onChange({ placements: p })} />
}

function DragPlace({ q, exhibit: e, src, locked, mark, placed, onChange }: { q: Question; exhibit: Exhibit; src?: string; locked: boolean; mark: (r: boolean, c: boolean) => string; placed: Record<string, string>; onChange: (p: Record<string, string>) => void }) {
  const [held, setHeld] = useState<string | null>(null)
  const [say, setSay] = useState('')
  const tray = useRef<HTMLDivElement>(null)
  const name = (id?: string | null) => e.tokens!.find(t => t.id === id)?.label ?? ''
  const put = (token: string, target: Target | null) => {
    const out = target && Object.keys(placed).find(k => k !== token && placed[k] === target.id)
    onChange(place(placed, token, target?.id ?? null)); setHeld(null)
    setSay((target ? `${name(token)} placed on ${target.label}.` : `${name(token)} returned to the tray.`) + (out ? ` ${name(out)} returned to the tray.` : ''))
    if (!target) tray.current?.querySelectorAll<HTMLButtonElement>('.token')[e.tokens!.findIndex(t => t.id === token)]?.focus()
  }
  const pick = (token: string) => { const next = held === token ? null : token; setHeld(next); setSay(next ? `${name(token)} picked up. Choose a location.` : `${name(token)} put down.`) }
  const drop = (ev: React.DragEvent, target: Target | null) => { ev.preventDefault(); const t = ev.dataTransfer.getData('text/plain'); if (!locked && e.tokens!.some(x => x.id === t)) put(t, target) }
  const over = (ev: React.DragEvent) => ev.preventDefault()
  const start = (ev: React.DragEvent, token: string) => { ev.dataTransfer.setData('text/plain', token); setHeld(null) }

  return <div onKeyDown={ev => { if (ev.key === 'Escape' && held) { setHeld(null); setSay('Cancelled.') } }}>
    <div ref={tray} className="tray" role="group" aria-label="Items to place" onDragOver={over} onDrop={ev => drop(ev, null)}>
      {e.tokens!.map(t => <button key={t.id} type="button" className={`token${placed[t.id] ? ' used' : ''}`} aria-pressed={held === t.id} disabled={locked}
        draggable={!locked} onDragStart={ev => start(ev, t.id)} onDragEnd={() => setHeld(null)} onClick={() => pick(t.id)}>
        {t.label}{placed[t.id] && <span className="sr">, placed on {e.targets!.find(x => x.id === placed[t.id])?.label}</span>}</button>)}
      {/* Always present, so the drawing never shifts while an item is being moved. */}
      <button type="button" className="back" disabled={!held || !placed[held]} onClick={() => held && put(held, null)}>Return to tray</button>
    </div>
    <ExhibitImage exhibit={e} src={src}>{e.targets!.map(t => {
      const token = Object.keys(placed).find(k => placed[k] === t.id)
      return <button key={t.id} type="button" className={`zone drop${token ? ' filled' : ''}${token ? mark(q.answer.placements![token] === t.id, true) : ''}`} style={at(e, t)} disabled={locked}
        aria-label={`${t.label}${token ? `, holds ${name(token)}` : ', empty'}`} draggable={!!token && !locked} onDragStart={ev => token && start(ev, token)} onDragEnd={() => setHeld(null)}
        onDragOver={over} onDrop={ev => { ev.stopPropagation(); drop(ev, t) }} onClick={() => held ? put(held, t) : token && pick(token)}><span aria-hidden="true">{token ? name(token) : t.id}</span></button>
    })}</ExhibitImage>
    <p role="status">{say || 'Drag each item to a location. Or select an item, then select its location.'}</p>
  </div>
}
