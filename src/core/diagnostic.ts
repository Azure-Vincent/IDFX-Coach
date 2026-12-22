import { shuffle } from './session'
import type { ExamConfig, History, Question } from './types'

export const DIAGNOSTIC = 30

/** Splits n in proportion to the weights. Leftover places go to the largest remainders. */
export function quotas(weights: number[], n: number): number[] {
  const sum = weights.reduce((a, b) => a + b, 0), exact = weights.map(w => n * w / sum), out = exact.map(Math.floor)
  const order = exact.map((x, i) => ({ i, rest: x - out[i]! })).sort((a, b) => b.rest - a.rest)
  for (let k = 0, left = n - out.reduce((a, b) => a + b, 0); k < left; k++) out[order[k]!.i]!++
  return out
}

/** 30 verified single questions in exam proportion, spread over the tasks of each area. Unseen questions come first, and lesson checks only fill gaps. */
export function pickDiagnostic(exam: ExamConfig, questions: Question[], history: Pick<History, 'attempts'>, random = Math.random): Question[] {
  const seen = new Set(history.attempts.map(a => a.questionId)), share = quotas(exam.areas.map(a => a.weight), DIAGNOSTIC)
  const rank = (q: Question) => Number(seen.has(q.id)) * 2 + Number(q.pool === 'lesson_check')
  const pool = shuffle(questions.filter(q => q.status === 'verified' && (q.pool === 'practice' || q.pool === 'lesson_check') && !q.vignetteId), random).sort((a, b) => rank(a) - rank(b))
  return shuffle(exam.areas.flatMap((area, i) => {
    const byTask = area.tasks.map(t => pool.filter(q => q.task === t.id)), out: Question[] = []
    while (out.length < share[i]! && byTask.some(l => l.length)) for (const l of byTask) if (l.length && out.length < share[i]!) out.push(l.shift()!)
    return out
  }), random)
}
