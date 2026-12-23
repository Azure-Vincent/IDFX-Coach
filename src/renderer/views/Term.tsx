import { inSentence } from '../../core/markdown'
import { createContext, useContext, useId, useRef } from 'react'
import type { GlossaryTerm } from '../../core/types'

export const Glossary = createContext<GlossaryTerm[]>([])

/** A word that shows its definition on hover, keyboard focus, click or tap. Escape closes it, and the pointer can move onto it. */
export function Term({ id, text }: { id: string; text?: string }) {
  const t = useContext(Glossary).find(g => g.id === id), box = useRef<HTMLSpanElement>(null), name = useId()
  const later = useRef<ReturnType<typeof setTimeout>>(undefined)
  const words = text ?? (t && inSentence(t.term)) ?? id.replaceAll('-', ' ')
  if (!t) return <>{words}</>
  const show = () => { clearTimeout(later.current); if (box.current?.isConnected && !box.current.matches(':popover-open')) box.current.showPopover() }
  const hide = () => { clearTimeout(later.current); if (box.current?.matches(':popover-open')) box.current.hidePopover() }
  const anchor = `--t${name.replace(/\W/g, '')}`
  return <span onPointerEnter={show} onPointerLeave={e => { const b = e.currentTarget.querySelector('button'); if (e.pointerType === 'mouse') later.current = setTimeout(() => { if (document.activeElement !== b) hide() }, 200) }}>
    <button type="button" className="term" style={{ anchorName: anchor }} aria-describedby={name} onClick={show} onFocus={show} onBlur={hide}
      onKeyDown={e => { if (e.key === 'Escape') { hide(); e.stopPropagation() } }}>{words}</button>
    <span ref={box} id={name} role="tooltip" popover="manual" className="definition" style={{ positionAnchor: anchor }}>
      <b>{t.term}</b> <span>{t.meaning}</span>{t.contrast && <> <span className="soft">{t.contrast}</span></>}{t.status !== 'verified' && <> <span className="bad">This definition has not been checked yet.</span></>}</span>
  </span>
}
