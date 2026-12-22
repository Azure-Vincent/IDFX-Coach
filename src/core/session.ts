import type { Filters, PracticeSession, Question } from './types'

export function shuffle<T>(list: readonly T[], random = Math.random): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!] }
  return a
}

/** Only verified questions count. Lesson checks join practice once verified. Samples are the unverified stage 2 set. Mock questions never appear here. */
export function eligible(all: Question[], mode: PracticeSession['mode'], f?: Partial<Filters>): Question[] {
  return all.filter(q =>
    (mode === 'samples' ? q.pool === 'practice' && q.status === 'needs_review' : (q.pool === 'practice' || q.pool === 'lesson_check') && q.status === 'verified') &&
    (!f?.areas?.length || f.areas.includes(q.area)) &&
    (!f?.types?.length || f.types.includes(q.vignetteId ? 'vignette' : q.type)) &&
    (!f?.difficulty?.length || f.difficulty.includes(q.difficulty)))
}

const fresh = (q: Question, random = Math.random) =>
  ({ questionId: q.id, revision: q.revision, response: {}, seconds: 0, ...(q.options && { optionOrder: shuffle(q.options.map(o => o.id), random) }) })

/** Starts a session with exactly these questions in this order. Vignette questions should already be together. */
export function sessionOf(questions: Question[], mode: PracticeSession['mode'], extra: { lessonId?: string } = {}, random = Math.random): PracticeSession {
  return { id: crypto.randomUUID(), mode, ...extra, startedAt: new Date().toISOString(), index: 0, items: questions.map(q => fresh(q, random)) }
}

/** The session if it has questions left to finish. A finished one can still be saved if the learner left its results by the menu. */
export const unfinished = (s: PracticeSession | undefined) => s && s.index < s.items.length ? s : undefined

/** Fits a saved session to the current bank. A changed question is asked afresh, or keeps its result if already answered. */
export function reconcile(s: PracticeSession, all: Map<string, Question>): PracticeSession | null {
  if (!s.items.every(i => all.has(i.questionId))) return null
  return { ...s, items: s.items.map(i => {
    const q = all.get(i.questionId)!
    if (q.revision === i.revision) return i
    return i.correct === undefined ? fresh(q) : { ...i, optionOrder: q.options?.map(o => o.id) }
  }) }
}

/** Questions from one vignette stay together and in their written order, even if that passes the count slightly. */
export function buildSession(all: Question[], mode: PracticeSession['mode'], f: Partial<Filters>, random = Math.random): PracticeSession {
  const groups = new Map<string, Question[]>()
  for (const q of eligible(all, mode, f)) groups.set(q.vignetteId ?? q.id, [...(groups.get(q.vignetteId ?? q.id) ?? []), q])
  const picked: Question[] = []
  for (const g of shuffle([...groups.values()], random)) {
    if (picked.length >= (f.count ?? Infinity)) break
    picked.push(...g.sort((a, b) => a.id.localeCompare(b.id)))
  }
  return sessionOf(picked, mode, {}, random)
}
