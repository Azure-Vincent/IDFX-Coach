import type { Source } from './types'

/** "8th" and "8th ed." are both written in the content. Both are shown as "8th ed." Years and dates stay as they are. */
export const editionLabel = (edition = '') => edition.replace(/^(\d+(?:st|nd|rd|th))(?: (?:ed\.?|edition))?$/, '$1 ed.')

const PLAIN = /^(?:pp?\. ?)?((?:\d+|[ivxl]+)(?:\s*[-\u2013,]\s*(?:\d+|[ivxl]+))*)$/
/** A source location as shown: "p. 34" or "pp. 34-36" for numbers, or the content's own words, such as "section 3.5". */
export const pageLabel = (page: string) => /^(\d|[ivxl]+(?=$|[-,\u2013]))/.test(page) ? `${/[-,;\u2013]| (to|and) /.test(page) ? 'pp.' : 'p.'} ${page}` : page

export interface SourceRow { name: string; detail: string; where: string; url?: string }
/** One row for each work. Entries that differ only in their place are joined, and the title is split so that what follows its name can recede. No word is left out. */
export function sourceRows(sources: Source[]): SourceRow[] {
  const works = new Map<string, { s: Source; pages: string[] }>()
  for (const s of sources) {
    const key = JSON.stringify([s.title, editionLabel(s.edition), s.url]), at = works.get(key) ?? { s, pages: [] }
    if (s.page && !at.pages.includes(s.page)) at.pages.push(s.page)
    works.set(key, at)
  }
  return [...works.values()].map(({ s, pages }) => {
    const numbers = pages.flatMap(p => PLAIN.exec(p)?.[1] ?? []), words = pages.filter(p => !PLAIN.test(p)).map(pageLabel)
    const cut = s.title.indexOf(' (', 1), name = cut < 0 ? s.title : s.title.slice(0, cut)
    return { name, detail: s.title.slice(name.length).trim(), where: [editionLabel(s.edition), numbers.length && pageLabel(numbers.join(', ')), words.join('; ')].filter(Boolean).join(', '), url: s.url }
  })
}
