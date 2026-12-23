import { addDays } from './dates'
import { isGuided, type Attempt, type ExamConfig, type GuidedLesson, type Lesson, type LessonProgress, type PracticeSession, type Question } from './types'

/** Lessons in blueprint order, grouped by area. Retired lessons are left out. */
export function lessonGroups(lessons: Lesson[], exam: ExamConfig) {
  return exam.areas.map(area => ({ area, lessons: area.tasks.flatMap(t => lessons.filter(l => l.task === t.id && l.status !== 'retired').sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }))) }))
}

/** 'updated' means it was read, but a newer revision has come out since. */
export function readState(l: Lesson, p?: LessonProgress): 'unread' | 'read' | 'updated' {
  return !p?.readAt ? 'unread' : l.revision > p.revision ? 'updated' : 'read'
}

/** The latest answer to each check question, counting only answers given in lesson checks. `attempts` are oldest first. */
export function checkResult(l: Lesson, attempts: Attempt[]) {
  const latest = new Map(attempts.filter(a => a.mode === 'lesson').map(a => [a.questionId, a.correct]))
  const answers = l.checkQuestionIds.flatMap(id => latest.get(id) ?? [])
  const right = answers.filter(Boolean).length, total = l.checkQuestionIds.length
  return { answered: answers.length, right, total, passed: total > 0 && right === total }
}

/** The check questions in order, or null unless every one of them is a verified lesson check. */
export const checkQuestions = (l: Lesson, questions: Question[]) => ready(l.checkQuestionIds, 'lesson_check', questions)
/** The questions kept for a later day, on the same terms. */
export const laterQuestions = (l: GuidedLesson, questions: Question[]) => ready(l.laterCheckIds, 'later_check', questions)
function ready(ids: string[], pool: Question['pool'], questions: Question[]): Question[] | null {
  const found = ids.flatMap(id => questions.find(q => q.id === id && q.pool === pool && q.status === 'verified') ?? [])
  return found.length && found.length === ids.length ? found : null
}

/** new: quick check not passed. waiting: passed, and the later check opens on `from`. due: it is open. learned: it was passed. */
export type Learning = { stage: 'new' | 'learned' } | { stage: 'waiting' | 'due'; from: string }
/** A lesson is learned only when all three later questions are right at the first try of a day after the quick check was passed. A miss moves the next try to another day. */
export function learning(l: GuidedLesson, attempts: Attempt[], today: string): Learning {
  const quick = new Map<string, boolean>(), later = new Map<string, boolean>(), tried = new Set<string>()
  let passed = '', last = ''
  for (const a of attempts) {
    if (a.mode !== 'lesson') continue
    if (!passed && l.checkQuestionIds.includes(a.questionId)) {
      quick.set(a.questionId, a.correct)
      if (l.checkQuestionIds.every(id => quick.get(id))) passed = last = a.day
    } else if (passed && a.day > passed && l.laterCheckIds.includes(a.questionId) && !tried.has(`${a.day} ${a.questionId}`)) {
      // Each day is a fresh try of all three.
      if (a.day !== last) later.clear()
      tried.add(`${a.day} ${a.questionId}`); later.set(a.questionId, a.correct); last = a.day
      if (l.laterCheckIds.every(id => later.get(id))) return { stage: 'learned' }
    }
  }
  if (!passed) return { stage: 'new' }
  const from = addDays(last, 1)
  return { stage: today >= from ? 'due' : 'waiting', from }
}
/** Lessons whose later check is open today */
export const dueLessons = (lessons: Lesson[], questions: Question[], attempts: Attempt[], today: string) =>
  lessons.filter((l): l is GuidedLesson => isGuided(l) && l.status === 'verified' && learning(l, attempts, today).stage === 'due' && !!laterQuestions(l, questions))
export const isLater = (l: Lesson, s: PracticeSession) => isGuided(l) && l.laterCheckIds.includes(s.items[0]?.questionId ?? '')

/** The unfinished check for this lesson, if one is open. */
export const openCheck = (l: Lesson, s?: PracticeSession) => s?.lessonId === l.id && s.index < s.items.length ? s : undefined

/** Splits printed pages such as "99-113, 120" into ranges, each with its first page. */
export function guidebookPages(page = ''): { label: string; first: number }[] {
  return [...page.matchAll(/(\d+)(?:\s*[-\u2013]\s*(\d+))?/g)].map(m => ({ label: m[2] ? `${m[1]}-${m[2]}` : m[1]!, first: Number(m[1]) }))
}
