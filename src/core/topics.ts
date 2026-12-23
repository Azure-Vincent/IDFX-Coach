import { eligible } from './session'
import type { History, Question, ReadingTopic, Topic } from './types'

const SET = 6
export const READING: [ReadingTopic, string, string][] = [
  ['read_plans', 'Plans', 'Floor, furniture, demolition and ceiling plans, and how they match sections'],
  ['read_symbols', 'Symbols', 'Tags, section marks, line types, hatches and electrical marks'],
  ['read_scales', 'Scales', 'Bar scales, dimension strings, and the right scale for a sheet'],
  ['read_matrices', 'Matrices', 'Adjacency and criteria tables, checked against a plan'],
  ['read_diagrams', 'Diagrams', 'Bubbles, blocks, stacks, zones, flow, sun and site']]

const inTopics = (questions: Question[], topics: Topic[]) => eligible(questions).filter(q => q.topic && topics.includes(q.topic) && q.pool === 'practice')

/** The next questions on these topics: new or missed ones first, then the ones answered longest ago, in order of difficulty. */
export function topicSet(questions: Question[], history: Pick<History, 'attempts'>, topics: Topic[], count = SET): Question[] {
  const last = new Map(history.attempts.map((a, at) => [a.questionId, { at, correct: a.correct }]))
  const rank = (q: Question) => { const l = last.get(q.id); return !l ? 0 : l.correct ? 2 : 1 }
  const order = inTopics(questions, topics).sort((a, b) => rank(a) - rank(b) || (last.get(a.id)?.at ?? 0) - (last.get(b.id)?.at ?? 0) || a.difficulty - b.difficulty || a.id.localeCompare(b.id))
  // With several topics, take the next one from each in turn, so that none is left for last.
  const queues = topics.map(t => order.filter(q => q.topic === t)), out: Question[] = []
  while (out.length < count && queues.some(l => l.length)) for (const l of queues) if (l.length && out.length < count) out.push(l.shift()!)
  return out.sort((a, b) => a.difficulty - b.difficulty || a.id.localeCompare(b.id))
}
export const wallPlans = (questions: Question[], history: Pick<History, 'attempts'>, count = SET) => topicSet(questions, history, ['wall_removal'], count)

/** Questions in a topic, and how many were right when last answered */
export function topicProgress(questions: Question[], history: Pick<History, 'attempts'>, topic: Topic) {
  const last = new Map(history.attempts.map(a => [a.questionId, a.correct])), all = inTopics(questions, [topic])
  return { total: all.length, tried: all.filter(q => last.has(q.id)).length, right: all.filter(q => last.get(q.id)).length }
}
