import { useState } from 'react'
import { guidebookPages } from '../../core/lessons'
import { editionLabel } from '../../core/sources'
import type { Lesson } from '../../core/types'
import { pageLabel, type ViewProps } from '../view'

export const date = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' })
/** A calendar day, without the year */
export const day = (d: string) => new Date(`${d}T12:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

/** One row for each source. Guidebook entries that differ only in their pages are joined. */
function sourceRows(l: Lesson) {
  const rows: (Lesson['sources'][number] & { pages: ReturnType<typeof guidebookPages> })[] = []
  for (const s of l.sources) {
    const pages = s.id === 'CG' ? guidebookPages(s.page) : []
    const same = pages.length ? rows.find(r => r.pages.length && r.title === s.title && r.edition === s.edition && r.url === s.url) : undefined
    if (same) same.pages.push(...pages.filter(p => !same.pages.some(x => x.label === p.label)))
    else rows.push({ ...s, pages })
  }
  rows.forEach(r => r.pages.sort((a, b) => a.first - b.first))
  return rows
}

function CodeRefs({ lesson: l }: { lesson: Lesson }) {
  if (!l.codeRefs?.length) return null
  return <><h3>Code references</h3><ul className="rows">{l.codeRefs.map((c, i) => <li key={i}>
      <b>{c.code} {c.edition}, {c.section}</b><br />{c.statement}{' '}
      {c.confirmedOn ? <span className="good">Confirmed on {date(`${c.confirmedOn}T12:00`)}.</span> : <span className="bad">Not confirmed in this edition. Read the value from the code text itself.</span>}
      {c.confirmedOn && c.confirmedIn?.startsWith('https://') && <> <button className="link" aria-label={`Open in browser: ${c.code} ${c.section}`} onClick={() => void window.idfx.openSource(c.confirmedIn!)}>Open in browser</button></>}
    </li>)}</ul></>
}

/** Folded away under one line, so the lesson ends with what to remember. */
export function LessonSources({ lesson: l, go }: { lesson: Lesson; go: ViewProps['go'] }) {
  // Which source the message belongs to, so it appears beside the button that was pressed.
  const [pdf, setPdf] = useState<{ source: number; message: string } | null>(null)
  const openPages = async (source: number, page: number) => {
    setPdf(null)
    const message = await window.idfx.openGuidebook(page).catch(() => 'The PDF could not be opened.')
    if (message) setPdf({ source, message })
  }
  return <section><details><summary>Sources and pages to read</summary><ul className="rows">{sourceRows(l).map((s, i) => <li key={i}>
      {s.title}{s.edition && `, ${editionLabel(s.edition)}`}{s.page && !s.pages.length && `, ${pageLabel(s.page)}`}
      {s.url?.startsWith('https://') && <> <button className="link" aria-label={`Open in browser: ${s.title}`} onClick={() => void window.idfx.openSource(s.url!)}>Open in browser</button></>}
      {s.pages.length > 0 && <>
        <div className="pages"><span>Open my PDF at</span>{s.pages.map(p => <button key={p.label} aria-label={`Open my PDF at p. ${p.label}`} onClick={() => void openPages(i, p.first)}>p. {p.label}</button>)}</div>
        <div role="status" className="reply">{pdf?.source === i && <><span className="bad">{pdf.message}</span> <button className="link" onClick={() => go('settings')}>Go to Settings</button></>}</div></>}
    </li>)}</ul><CodeRefs lesson={l} /></details></section>
}
