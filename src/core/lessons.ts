import type { Attempt, ExamConfig, Lesson, LessonProgress, PracticeSession, Question } from './types'

/** Lessons in blueprint order, grouped by area. Retired lessons are left out. */
export function lessonGroups(lessons: Lesson[], exam: ExamConfig) {
  return exam.areas.map(area => ({ area, lessons: area.tasks.flatMap(t => lessons.filter(l => l.task === t.id && l.status !== 'retired')) }))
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
export function checkQuestions(l: Lesson, questions: Question[]): Question[] | null {
  const found = l.checkQuestionIds.flatMap(id => questions.find(q => q.id === id && q.pool === 'lesson_check' && q.status === 'verified') ?? [])
  return found.length && found.length === l.checkQuestionIds.length ? found : null
}

/** The unfinished check for this lesson, if one is open. */
export const openCheck = (l: Lesson, s?: PracticeSession) => s?.lessonId === l.id && s.index < s.items.length ? s : undefined

/** Splits printed pages such as "99-113, 120" into ranges, each with its first page. */
export function guidebookPages(page = ''): { label: string; first: number }[] {
  return [...page.matchAll(/(\d+)(?:\s*[-\u2013]\s*(\d+))?/g)].map(m => ({ label: m[2] ? `${m[1]}-${m[2]}` : m[1]!, first: Number(m[1]) }))
}
