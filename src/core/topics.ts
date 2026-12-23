import { eligible } from './session'
import type { History, Question } from './types'

const SET = 6
/** The next floor plans to practice: new or missed ones first, then the ones answered longest ago, in order of difficulty. */
export function wallPlans(questions: Question[], history: Pick<History, 'attempts'>, count = SET): Question[] {
  const last = new Map(history.attempts.map((a, at) => [a.questionId, { at, correct: a.correct }]))
  const rank = (q: Question) => { const l = last.get(q.id); return !l ? 0 : l.correct ? 2 : 1 }
  return eligible(questions).filter(q => q.topic === 'wall_removal' && q.pool === 'practice')
    .sort((a, b) => rank(a) - rank(b) || (last.get(a.id)?.at ?? 0) - (last.get(b.id)?.at ?? 0) || a.difficulty - b.difficulty || a.id.localeCompare(b.id))
    .slice(0, count).sort((a, b) => a.difficulty - b.difficulty || a.id.localeCompare(b.id))
}
