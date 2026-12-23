/** The small part of markdown that lessons may use: paragraphs, "- " and "1. " lists, **bold**, *italic*, and glossary links, [[id]] or [[id|words]]. Everything else stays plain text. */
export type Inline = string | { style: 'strong' | 'em'; children: Inline[] } | { term: string; text?: string }
export type Block = { type: 'p'; children: Inline[] } | { type: 'ul' | 'ol'; start: number; items: Inline[][] }

// Asterisks count as marks only at the edge of a word, so 2 * 3 and 2*3*4 are left alone.
const MARK = /\*\*(?=\S)(.+?)(?<=\S)\*\*(?!\*)|(?<![\w*])\*(?=[^\s*])((?:[^*]|\*\*[^*]+\*\*)+?)(?<=\S)\*(?![\w*])/

const LINK = /\[\[([a-z0-9-]+)(?:\|([^\]|]+))?\]\]/
// Bold and italic are read first, because they may hold a glossary link: **a [[net-area]] rule**
export function parseInline(text: string): Inline[] {
  const out: Inline[] = []
  for (let rest = text; rest;) {
    const m = MARK.exec(rest)
    if (!m) { out.push(...links(rest)); break }
    out.push(...links(rest.slice(0, m.index)), { style: m[1] !== undefined ? 'strong' : 'em', children: parseInline(m[1] ?? m[2]!) })
    rest = rest.slice(m.index + m[0].length)
  }
  return out
}
function links(text: string): Inline[] {
  const m = LINK.exec(text)
  if (!m) return text ? [text] : []
  return [...links(text.slice(0, m.index)), { term: m[1]!, ...(m[2] && { text: m[2] }) }, ...links(text.slice(m.index + m[0].length))]
}

export function parseMarkdown(source: string): Block[] {
  const blocks: ({ type: 'p'; text: string } | { type: 'ul' | 'ol'; start: number; items: string[] })[] = []
  let gap = true
  for (const line of source.split(/\r?\n/)) {
    if (!line.trim()) { gap = true; continue }
    const last = blocks.at(-1)
    const m = /^\s*(?:([-*])|(\d{1,3})\.)\s+(.*)$/.exec(line)
    const type = m?.[1] ? 'ul' : 'ol'
    // Inside a paragraph, only "1." starts a list, so a wrapped line that begins with another number stays text.
    if (m && (gap || last?.type !== 'p' || type === 'ul' || m[2] === '1')) {
      if (last && last.type === type) last.items.push(m[3]!)
      else blocks.push({ type, start: Number(m[2] ?? 1), items: [m[3]!] })
    } else if (last && last.type !== 'p' && (!gap || /^\s{2,}/.test(line))) last.items.push(`${last.items.pop()} ${line.trim()}`)
    else if (last?.type === 'p' && !gap) last.text += ` ${line.trim()}`
    else blocks.push({ type: 'p', text: line.trim() })
    gap = false
  }
  return blocks.map(b => b.type === 'p' ? { type: 'p', children: parseInline(b.text) } : { ...b, items: b.items.map(parseInline) })
}

/** A glossary term as it reads inside a sentence: "Occupant load" becomes "occupant load", but "PCBs" and names keep their capitals. */
export const inSentence = (term: string) => {
  const t = term.replace(/\s*\(.*\)/, '')
  return /[A-Z]/.test(t.slice(1)) ? t : t.toLowerCase()
}
