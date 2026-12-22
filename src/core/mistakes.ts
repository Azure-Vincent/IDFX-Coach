import { addDays } from './dates'
import type { Attempt, Cause, History, Question } from './types'

export const CAUSES: [Cause, string][] = [['concept', 'Concept gap'], ['misread', 'Misread'], ['calculation', 'Calculation'], ['lookup', 'Code lookup'], ['time', 'Time']]
/** Different days a missed question must be answered right on before it clears. */
export const DAYS_TO_CLEAR = 3

export interface Mistake {
  question: Question
  /** Local day of the most recent wrong answer, and whether the learner was certain of it */
  wrongOn: string; confident: boolean
  cause?: Cause
  /** Different later days answered right, 0 to 3. The day of the miss does not count, because the answer was just shown */
  rightDays: number
  /** First local day a re-test counts, which is the day after the last answer */
  dueOn: string; due: boolean
}
export interface Cleared { question: Question; wrongOn: string; clearedOn: string; cause?: Cause }

function log(questions: Question[], history: History, today: string) {
  const byQuestion = new Map<string, Attempt[]>()
  for (const a of history.attempts) { const list = byQuestion.get(a.questionId); if (list) list.push(a); else byQuestion.set(a.questionId, [a]) }
  return questions.filter(q => q.status === 'verified' && q.pool !== 'mock').flatMap(question => {
    const all = byQuestion.get(question.id) ?? [], at = all.findLastIndex(a => !a.correct)
    if (at < 0) return []
    const wrong = all[at]!, right = [...new Set(all.slice(at + 1).map(a => a.day).filter(d => d > wrong.day))]
    const dueOn = addDays(all.at(-1)!.day, 1)
    return [{ question, wrongOn: wrong.day, confident: wrong.confidence === 'certain', cause: history.causes[question.id], right, dueOn, due: dueOn <= today }]
  })
}

/** Questions missed and not yet right on three different days since. Confident mistakes first, then the most recent. */
export function openMistakes(questions: Question[], history: History, today: string): Mistake[] {
  return log(questions, history, today).filter(m => m.right.length < DAYS_TO_CLEAR)
    .map(({ right, ...m }) => ({ ...m, rightDays: right.length }))
    .sort((a, b) => Number(b.confident) - Number(a.confident) || b.wrongOn.localeCompare(a.wrongOn) || a.question.id.localeCompare(b.question.id))
}

/** Questions that were missed and have since cleared, most recently cleared first. */
export function clearedMistakes(questions: Question[], history: History, today: string): Cleared[] {
  return log(questions, history, today).filter(m => m.right.length >= DAYS_TO_CLEAR)
    .map(({ question, wrongOn, cause, right }) => ({ question, wrongOn, cause, clearedOn: right[DAYS_TO_CLEAR - 1]! }))
    .sort((a, b) => b.clearedOn.localeCompare(a.clearedOn) || a.question.id.localeCompare(b.question.id))
}

/** The due questions in re-test order. Due questions from one vignette stay together and in their written order. */
export function retest(mistakes: Mistake[]): Question[] {
  const groups = new Map<string, Question[]>()
  for (const { question: q, due } of mistakes) if (due) groups.set(q.vignetteId ?? q.id, [...(groups.get(q.vignetteId ?? q.id) ?? []), q])
  return [...groups.values()].flatMap(g => g.sort((a, b) => a.id.localeCompare(b.id)))
}
