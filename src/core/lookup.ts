import { shuffle } from './session'
import type { BookId, CodeBook, Drill, LookupTask } from './types'

export const ROUND = 8
/** Chapter that holds a section */
export const chapterOf = (books: CodeBook[], book: BookId, section: string) => books.find(b => b.id === book)?.chapters.find(c => c.sections.some(s => s.id === section))

/** The next round: missed tasks first, then new ones, then those done longest ago. The round itself is shuffled. */
export function lookupRound(tasks: LookupTask[], drills: Drill[], count = ROUND, random = Math.random): LookupTask[] {
  const last = new Map(drills.flatMap((d, at) => d.kind === 'lookup' ? [[d.item, { at, correct: d.correct }] as const] : []))
  const rank = (t: LookupTask) => { const l = last.get(t.id); return !l ? 1 : l.correct ? 2 : 0 }
  const open = shuffle(tasks.filter(t => t.status === 'verified'), random).sort((a, b) => rank(a) - rank(b) || (last.get(a.id)?.at ?? 0) - (last.get(b.id)?.at ?? 0))
  return shuffle(open.slice(0, count), random)
}

export interface Pick { book?: BookId; chapter?: string; section?: string }
/** How far along the path the pick was right */
export function judge(books: CodeBook[], t: LookupTask, p: Pick): 'right' | 'chapter' | 'book' | 'wrong' {
  if (p.book !== t.book) return 'wrong'
  if (p.chapter !== chapterOf(books, t.book, t.section)?.id) return 'book'
  return p.section === t.section ? 'right' : 'chapter'
}
/** Middle value, which one slow task cannot distort */
export const median = (l: number[]) => { const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return !s.length ? 0 : s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2 }
