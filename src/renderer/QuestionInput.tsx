import { useRef, useState } from 'react'
import { parseNumber, place } from '../core/grade'
import type { Exhibit, Question, Response, SessionItem, Target } from '../core/types'
import './question-input.css'

export const letter = (i: number) => String.fromCharCode(65 + i)

/** `names` gives the text to show on each zone in the enlarged copy, when it is not just the zone's own letter. */
export function ExhibitImage({ exhibit, src, names, children }: { exhibit: Exhibit; src?: string; names?: Record<string, string>; children?: React.ReactNode }) {
  const big = useRef<HTMLDialogElement>(null)
  const ratio = { '--ratio': exhibit.width / exhibit.height } as React.CSSProperties
  return <>
    <div className="pan" role="region" aria-label="Drawing" tabIndex={0}><div className="exhibit" style={ratio}><img src={src} alt={exhibit.alt} draggable={false} />{children}</div></div>
    <p className="enlarge"><button type="button" onClick={() => big.current?.showModal()}>Enlarge drawing</button></p>
    <dialog ref={big} className="enlarged" aria-label="Enlarged drawing">
      <form method="dialog"><button autoFocus>Close</button></form>
      <div className="exhibit" style={ratio}><img src={src} alt={exhibit.alt} />
        {exhibit.targets?.map(t => <span key={t.id} className={`zone${names ? ' drop' : ''}${names?.[t.id] ? ' named' : ''}`} style={at(exhibit, t)} aria-hidden="true">{names?.[t.id] ?? t.id}</span>)}</div>
    </dialog>
  </>
}
const at = (e: Exhibit, t: Target) => ({
  left: `${t.shape.x / e.width * 100}%`, top: `${t.shape.y / e.height * 100}%`, width: `${t.shape.w / e.width * 100}%`, height: `${t.shape.h / e.height * 100}%` })

interface Props { question: Question; item: SessionItem; src?: string; locked: boolean; onChange: (r: Response) => void }

export function QuestionInput({ question: q, item, src, locked, onChange }: Props) {
  const r = item.response
  const graded = locked && item.correct !== undefined
  const mark = (right: boolean, chosen: boolean) => graded ? (right ? ' right' : chosen ? ' wrong' : '') : ''

  if (q.type === 'multiple_choice') {
    const options = (item.optionOrder ?? []).flatMap(id => q.options!.find(o => o.id === id) ?? [])
    return <>{q.exhibit && <ExhibitImage exhibit={q.exhibit} src={src} />}
      <fieldset className="options" disabled={locked}><legend className="sr">Answer options</legend>
        {options.map((o, i) => {
          const right = o.id === q.answer.optionId, chosen = o.id === r.optionId
          return <label key={o.id} className={`option${mark(right, chosen)}`}>
            <input type="radio" name={q.id} checked={chosen} onChange={() => onChange({ optionId: o.id })} /><b>{letter(i)}</b><span>{o.text}</span>
            {graded && (right || chosen) && <strong>{right ? (chosen ? 'Right, your choice' : 'Right answer') : 'Wrong, your choice'}</strong>}</label>
        })}
      </fieldset></>
  }

  if (q.type === 'fill_blank') {
    const bad = !!r.text && parseNumber(r.text) === null
    return <>{q.exhibit && <ExhibitImage exhibit={q.exhibit} src={src} />}
      <div className={`fill${mark(!!item.correct, true)}`}><label htmlFor="fill">Your answer</label>
        <div><input id="fill" inputMode="decimal" autoComplete="off" readOnly={locked} value={r.text ?? ''} aria-describedby="round" aria-invalid={bad} onChange={e => onChange({ text: e.target.value })} /> <span>{q.answer.unit}</span>{graded && <strong>{item.correct ? 'Right' : 'Wrong'}</strong>}</div>
        <p id="round" className="soft">{q.answer.rounding}</p>
        <p className="bad" role="status">{bad && 'Enter digits only, such as 1,250 or 12.5.'}</p></div></>
  }

  const e = q.exhibit!
  if (q.type === 'hot_spot') {
    const label = (id?: string) => e.targets!.find(t => t.id === id)?.label
    const word = (t: Target) => !graded ? '' : t.id === q.answer.targetId ? (item.correct ? 'Right' : 'Right answer') : t.id === r.targetId ? 'Wrong' : ''
    return <>
      <ExhibitImage exhibit={e} src={src}>{e.targets!.map(t =>
        <button key={t.id} type="button" className={`zone${roomy(e, t) ? ' see' : ''}${mark(t.id === q.answer.targetId, t.id === r.targetId)}`} style={at(e, t)} aria-pressed={r.targetId === t.id} aria-label={t.label + (word(t) && `, ${word(t).toLowerCase()}`)} disabled={locked}
          onClick={() => onChange({ targetId: t.id })}><span aria-hidden="true">{t.id}</span></button>)}<Tags e={e} word={word} /></ExhibitImage>
      <p className="say" role="status">{graded ? (item.correct ? `Right: ${label(r.targetId)}.` : !r.targetId ? `You did not answer. Right answer: ${label(q.answer.targetId)}.` : `You chose ${label(r.targetId)}. Right answer: ${label(q.answer.targetId)}.`)
        : r.targetId ? `${label(r.targetId)} selected.` : 'Select one zone. With the keyboard, press Tab to move and Enter to select.'}</p></>
  }

  return <DragPlace q={q} exhibit={e} src={src} locked={locked} graded={graded} placed={r.placements ?? {}} onChange={p => onChange({ placements: p })} />
}

/** A large zone lets the drawing show through, with its letter in the corner, because there may be words under it. */
const roomy = (e: Exhibit, { shape: s }: Target) => s.w * 700 / e.width >= 80 && s.h * 700 / e.width >= 36

type Box = Target['shape']
const hits = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
/** The words for graded zones. Each goes just outside its zone, on the first side where it covers no other zone or word. Screen readers get the same word in the zone's name. */
function Tags({ e, word }: { e: Exhibit; word: (t: Target) => string }) {
  const taken = e.targets!.map(t => t.shape)
  return e.targets!.filter(word).map(t => {
    // Room for the word at the drawing's least width, in the drawing's own units.
    const { x, y, w, h } = t.shape, tw = word(t).length * 8 + 12, th = 23, right = x + w - tw
    const sides: [string, number, number][] = [['above', x, y - th], ['above end', right, y - th], ['below', x, y + h], ['below end', right, y + h], ['after', x + w, y], ['before', x - tw, y]]
    const box = (s: typeof sides[0]) => ({ x: s[1], y: s[2], w: tw, h: th })
    const free = sides.find(s => s[1] >= 0 && s[2] >= 0 && s[1] + tw <= e.width && s[2] + th <= e.height && !taken.some(o => o !== t.shape && hits(box(s), o))) ?? sides[0]!
    taken.push(box(free))
    return <div key={t.id} className={`verdict ${free[0]}${word(t) === 'Wrong' ? ' no' : ''}`} style={at(e, t)} aria-hidden="true"><b>{word(t)}</b></div>
  })
}

function DragPlace({ q, exhibit: e, src, locked, graded, placed, onChange }: { q: Question; exhibit: Exhibit; src?: string; locked: boolean; graded: boolean; placed: Record<string, string>; onChange: (p: Record<string, string>) => void }) {
  const [held, setHeld] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const [say, setSay] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const name = (id?: string | null) => e.tokens!.find(t => t.id === id)?.label ?? ''
  const short = (t: Target) => t.label.split(',')[0]
  const on = (t: Target) => Object.keys(placed).find(k => placed[k] === t.id)
  const correct = (token: string) => q.answer.placements![token] === placed[token]
  const word = (t: Target) => { const token = on(t); return !graded || !token ? '' : correct(token) ? 'Right' : 'Wrong' }
  // A click made with Enter or Space has no click count. Then focus goes where the next step is.
  const byKey = (ev: React.MouseEvent) => ev.detail === 0
  const show = (token: string | undefined, focus: boolean) => {
    const el = root.current?.querySelectorAll<HTMLElement>('.token')[e.tokens!.findIndex(t => t.id === token)]
    if (!el) return
    el.parentElement!.scrollLeft = el.offsetLeft - 8
    if (focus) el.focus({ preventScroll: true })
  }
  const put = (token: string, target: Target | null, keys = false) => {
    const out = target && Object.keys(placed).find(k => k !== token && placed[k] === target.id)
    const now = place(placed, token, target?.id ?? null)
    onChange(now); setHeld(null); setOver(null)
    setSay((target ? `${name(token)} placed on ${short(target)}.` : `${name(token)} returned to the tray.`) + (out ? ` ${name(out)} returned to the tray.` : ''))
    if (target) show(e.tokens!.find(t => !now[t.id])?.id, keys)
    else show(token, true)
  }
  const pick = (token: string, keys = false) => {
    const next = held === token ? null : token
    setHeld(next); setSay(next ? `${name(token)} picked up. Choose a location.` : `${name(token)} put down.`)
    if (next && keys) root.current?.querySelector<HTMLElement>('button.drop:not(.filled)')?.focus()
  }
  const drop = (ev: React.DragEvent, target: Target | null) => { ev.preventDefault(); const t = ev.dataTransfer.getData('text/plain'); if (!locked && e.tokens!.some(x => x.id === t)) put(t, target) }
  const allow = (ev: React.DragEvent) => ev.preventDefault()
  const start = (ev: React.DragEvent, token: string) => { ev.dataTransfer.setData('text/plain', token); setHeld(null) }
  const end = () => { setHeld(null); setOver(null) }
  const right = e.tokens!.filter(t => correct(t.id)).length

  return <div ref={root} className={`drag${held ? ' placing' : ''}${graded ? ' graded' : ''}`} onKeyDown={ev => { if (ev.key === 'Escape' && held) { show(held, true); setHeld(null); setSay('Cancelled.') } }}>
    {/* The tray stays in view above the drawing, with the message about the last move. */}
    <div className="tray" onDragOver={allow} onDrop={ev => drop(ev, null)}>
      <div className="tokens" role="group" aria-label="Items to place">
        {e.tokens!.map(t => <button key={t.id} type="button" className={`token${placed[t.id] ? ' used' : ''}`} aria-pressed={held === t.id} disabled={locked}
          draggable={!locked} onDragStart={ev => start(ev, t.id)} onDragEnd={end} onClick={ev => pick(t.id, byKey(ev))}>
          {t.label}{placed[t.id] && <span className="sr">, placed on {e.targets!.find(x => x.id === placed[t.id])?.label}</span>}</button>)}
        {/* Always present, so the drawing never shifts while an item is being moved. */}
        <button type="button" className="back" disabled={!held || !placed[held]} onClick={() => held && put(held, null)}>Return to tray</button>
      </div>
      <p className="say" role="status">{graded ? `${right} of ${e.tokens!.length} placed correctly.` : say || 'Drag each item, or select it and then its location.'}</p>
    </div>
    <ExhibitImage exhibit={e} src={src} names={Object.fromEntries(Object.entries(placed).map(([k, at]) => [at, name(k)]))}>{e.targets!.map(t => {
      const token = on(t)
      return <button key={t.id} type="button" className={`zone drop${token ? ' filled' : ''}${token && held === token ? ' held' : ''}${over === t.id ? ' over' : ''}${word(t) && ` ${word(t).toLowerCase()}`}`} style={at(e, t)} disabled={locked}
        aria-label={`${t.label}${token ? `, holds ${name(token)}` : ', empty'}${word(t) && `, ${word(t).toLowerCase()}`}`} draggable={!!token && !locked} onDragStart={ev => token && start(ev, token)} onDragEnd={end}
        onDragOver={ev => { allow(ev); setOver(t.id) }} onDragLeave={() => setOver(null)} onDrop={ev => { ev.stopPropagation(); drop(ev, t) }}
        onClick={ev => held && held !== token ? put(held, t, byKey(ev)) : token && pick(token)}><span aria-hidden="true">{token ? name(token) : t.id}</span></button>
    })}<Tags e={e} word={word} /></ExhibitImage>
  </div>
}
