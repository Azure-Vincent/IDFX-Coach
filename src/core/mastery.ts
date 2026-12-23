import { daysBetween } from './dates'
import { eligible, shuffle } from './session'
import { isGuided, type AreaId, type Attempt, type ExamConfig, type History, type Lesson, type Question } from './types'

// Dates are local calendar days, YYYY-MM-DD. Counting them in UTC keeps every day the same length across daylight saving.
const DAY = 86_400_000

export interface Data { exam: ExamConfig; questions: Question[]; history: Pick<History, 'attempts'> }

const HALF_LIFE = 21, MIN_ANSWERS = 10, TREND_DAYS = 14, MIN_TREND = 5
const DIFFICULTY = { 1: 1, 2: 1.25, 3: 1.5 }
/** The prior of 0.5 counts as this many recent easy answers. */
const PRIOR = 4
const MAX_GAP = 28, MAX_PUSH = 4

type Known = Attempt & { question: Question }
/** Answers, oldest first, whose question is still in the verified bank. Mock questions are left out. */
const known = ({ questions, history }: Data): Known[] => {
  const bank = new Map(questions.filter(q => q.status === 'verified' && q.pool !== 'mock').map(q => [q.id, q]))
  return history.attempts.flatMap(a => { const question = bank.get(a.questionId); return question ? [{ ...a, question }] : [] })
}
const age = (a: Attempt, today: string) => Math.max(0, daysBetween(a.day, today))

/** Weighted right answers and total weight. Harder questions count more and, with `fade`, recent answers count more. */
function weigh(list: Known[], today: string, fade: boolean) {
  let right = 0, total = 0
  for (const a of list) {
    const w = DIFFICULTY[a.question.difficulty] * (fade ? 0.5 ** (age(a, today) / HALF_LIFE) : 1)
    total += w; if (a.correct) right += w
  }
  return { right, total }
}
function level(list: Known[], today: string) {
  const { right, total } = weigh(list, today, true)
  return { answers: list.length, right: list.filter(a => a.correct).length, mastery: list.length < MIN_ANSWERS ? null : right / total, smoothed: (right + PRIOR / 2) / (total + PRIOR) }
}

export interface AreaMastery {
  area: AreaId; name: string; weight: number; answers: number
  /** 0 to 1, or null below 10 answers */
  mastery: number | null
  /** Change in share correct, last 14 days against the 14 before. Null when either has under 5 answers. */
  trend: number | null
}
export function areaMastery(data: Data, today: string): AreaMastery[] {
  const all = known(data)
  return data.exam.areas.map(({ id, name, weight }) => {
    const list = all.filter(a => a.question.area === id)
    const recent = list.filter(a => age(a, today) < TREND_DAYS)
    const before = list.filter(a => age(a, today) >= TREND_DAYS && age(a, today) < 2 * TREND_DAYS)
    const share = (l: Known[]) => { const w = weigh(l, today, false); return w.right / w.total }
    const { answers, mastery } = level(list, today)
    return { area: id, name, weight, answers, mastery, trend: recent.length < MIN_TREND || before.length < MIN_TREND ? null : share(recent) - share(before) }
  })
}

/** For each question, whether its latest answer was right, when it was last right, and whether a confident miss still stands. */
function latest(list: Known[]) {
  const map = new Map<string, { correct: boolean; rightDay?: string; confidentMiss: boolean }>()
  for (const a of list) {
    const old = map.get(a.questionId)
    map.set(a.questionId, a.correct ? { correct: true, rightDay: a.day, confidentMiss: false }
      : { correct: false, rightDay: old?.rightDay, confidentMiss: old?.confidentMiss || a.confidence === 'certain' })
  }
  return map
}

export interface TaskPriority {
  task: string; name: string; area: AreaId; areaName: string; areaWeight: number
  answers: number; right: number; mastery: number | null
  /** Days since the last answer, or null if never practiced */
  gap: number | null
  /** Questions missed while certain and not answered right since */
  confidentMisses: number
  priority: number
}
/** Every exam task, highest priority first. An area's weight is split evenly between its tasks, because CIDQ publishes no task weights. */
export function taskPriorities(data: Data, today: string): TaskPriority[] {
  const all = known(data), total = data.exam.areas.reduce((n, a) => n + a.weight, 0)
  return data.exam.areas.flatMap(area => area.tasks.map(t => {
    const list = all.filter(a => a.question.task === t.id)
    const { answers, right, mastery, smoothed } = level(list, today)
    const gap = list.length ? Math.min(...list.map(a => age(a, today))) : null
    const confidentMisses = [...latest(list).values()].filter(x => x.confidentMiss).length
    // 0.5 when practiced today, rising to 1.5 after four weeks or when never practiced
    const time = 0.5 + Math.min(gap ?? MAX_GAP, MAX_GAP) / MAX_GAP
    const push = 1 + Math.min(confidentMisses, MAX_PUSH) / 8
    return { task: t.id, name: t.name, area: area.id, areaName: area.name, areaWeight: area.weight / total, answers, right, mastery, gap, confidentMisses,
      priority: area.weight / total / area.tasks.length * (1 - smoothed) * time * push }
  })).sort((a, b) => b.priority - a.priority)
}

/** Why a task ranks where it does, in plain words. */
export function reasons(t: TaskPriority): string[] {
  const weight = `${t.areaName} is ${Math.round(t.areaWeight * 100)}% of the exam.`
  if (t.gap === null) return ['You have not practiced this topic yet.', weight]
  const s = (n: number) => n === 1 ? '' : 's'
  return [`You got ${t.right} of ${t.answers} answer${s(t.answers)} right.`,
    ...(t.confidentMisses ? [`You were certain on ${t.confidentMisses} question${s(t.confidentMisses)} you missed and have not answered right since.`] : []),
    ...(t.gap >= 7 ? [`You last practiced it ${t.gap} days ago.`] : []), weight]
}

export interface Readiness {
  /** Whole percentages, or null when there is not enough to go on */
  range: { low: number; high: number } | null
  firstAnswers: number
  /** What is still needed before a range can be shown */
  missing: { answers: number; areas: { area: AreaId; name: string; needed: number }[] }
}
const READY_TOTAL = 60, READY_AREA = 5
/** A 90% interval for percent correct on questions not seen before, weighted like the exam. It is not a scaled score or a pass prediction. */
export function readiness(data: Data): Readiness {
  const seen = new Set<string>()
  const first = known(data).filter(a => !seen.has(a.questionId) && seen.add(a.questionId))
  const by = data.exam.areas.map(a => { const l = first.filter(x => x.question.area === a.id); return { ...a, n: l.length, right: l.filter(x => x.correct).length } })
  const missing = { answers: Math.max(0, READY_TOTAL - first.length), areas: by.filter(a => a.n < READY_AREA).map(a => ({ area: a.id, name: a.name, needed: READY_AREA - a.n })) }
  if (missing.answers || missing.areas.length) return { range: null, firstAnswers: first.length, missing }
  const total = by.reduce((n, a) => n + a.weight, 0)
  // Half an imaginary right and wrong answer per area (Jeffreys prior), so 5 out of 5 is not treated as certainty.
  let mean = 0, variance = 0, observed = 0
  for (const a of by) {
    const w = a.weight / total, p = (a.right + 0.5) / (a.n + 1)
    mean += w * p; variance += w * w * p * (1 - p) / (a.n + 2); observed += w * a.right / a.n
  }
  const half = 1.645 * Math.sqrt(variance), round = (n: number) => Number((n * 100).toFixed(6))
  return { range: { low: Math.max(0, Math.floor(round(Math.min(mean - half, observed)))), high: Math.min(100, Math.ceil(round(Math.max(mean + half, observed)))) }, firstAnswers: first.length, missing }
}

const RESERVE_MINUTES = 20, PACE_ANSWERS = 50, ABSURD = 600
export interface Pace { target: number; answers: number; average: number | null }
/** Seconds per question over the last 50 answers. Times over 10 minutes are left out. `average` is null below 10 answers. */
export function pace(data: Data): Pace {
  const times = known(data).map(a => a.seconds).filter(s => s > 0 && s <= ABSURD).slice(-PACE_ANSWERS)
  return { target: Math.floor((data.exam.minutes - RESERVE_MINUTES) * 60 / data.exam.items.total), answers: times.length,
    average: times.length < MIN_ANSWERS ? null : Math.round(times.reduce((a, b) => a + b, 0) / times.length) }
}

/** Verified practice questions for weak spots. A scenario counts as a whole if any of its questions is on the task. */
export function weakPool(questions: Question[], task?: string): Question[] {
  const all = eligible(questions)
  if (!task) return all
  const scenarios = new Set(all.filter(q => q.task === task).map(q => q.vignetteId))
  return all.filter(q => q.task === task || (q.vignetteId && scenarios.has(q.vignetteId)))
}

const REST_DAYS = 2, AREA_SHARE = 0.4
/**
 * Picks about n questions, tasks drawn at random in proportion to priority. Scenarios stay together, so a set can run slightly over n.
 * Questions answered right in the last 2 days come only when nothing else is left. No area passes 40% while others still have questions.
 */
export function pickWeak(data: Data, today: string, { count = 10, task, random = Math.random }: { count?: number; task?: string; random?: () => number } = {}): Question[] {
  const state = latest(known(data)), priority = new Map(taskPriorities(data, today).map(t => [t.task, t.priority]))
  const map = new Map<string, Question[]>()
  for (const q of weakPool(data.questions, task)) map.set(q.vignetteId ?? q.id, [...(map.get(q.vignetteId ?? q.id) ?? []), q])
  let left = [...map.values()].map(g => ({
    questions: g.sort((a, b) => a.id.localeCompare(b.id)),
    rested: !g.some(q => { const d = state.get(q.id)?.rightDay; return d !== undefined && daysBetween(d, today) <= REST_DAYS }),
    // Unseen questions and ones missed last time
    wanted: g.some(q => !state.get(q.id)?.correct)
  }))
  const picked: Question[] = [], cap = Math.max(1, Math.floor(count * AREA_SHARE))
  const inArea = (l: Question[], area: AreaId) => l.filter(q => q.area === area).length
  while (picked.length < count && left.length) {
    const fits = (g: typeof left[number]) => picked.length + g.questions.length <= count
    const spread = (g: typeof left[number]) => g.questions.every(q => inArea(picked, q.area) + inArea(g.questions, q.area) <= cap)
    const rested = left.some(g => g.rested) ? left.filter(g => g.rested) : left
    const pool = [rested.filter(g => spread(g) && fits(g)), rested.filter(spread), rested.filter(fits), rested].find(l => l.length)!
    const tasks = [...new Set(pool.flatMap(g => g.questions.map(q => q.task)))].filter(t => !task || t === task).map(t => ({ t, p: priority.get(t) ?? 0 }))
    let r = random() * tasks.reduce((n, x) => n + x.p, 0)
    const choice = (tasks.find(x => (r -= x.p) < 0) ?? tasks.at(-1)!).t
    const options = pool.filter(g => g.questions.some(q => q.task === choice))
    const best = options.some(g => g.wanted) ? options.filter(g => g.wanted) : options
    const g = shuffle(best, random)[0]!
    picked.push(...g.questions); left = left.filter(x => x !== g)
  }
  return picked
}

export const isRead = (history: Pick<History, 'lessons'>, l: Lesson) => !!history.lessons[l.id]?.readAt
/** Verified lessons not read yet, in task priority order. */
export function unreadLessons(lessons: Lesson[], history: Pick<History, 'lessons'>, priorities: TaskPriority[]): Lesson[] {
  const open = lessons.filter(l => l.status === 'verified' && !isRead(history, l)).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }))
  const byId = new Map(open.map(l => [l.id, l])), out = new Set<Lesson>(), seen = new Set<string>()
  // A lesson comes after the unread lessons it builds on, even when those belong to another task.
  const add = (l: Lesson) => {
    if (seen.has(l.id)) return
    seen.add(l.id)
    if (isGuided(l)) for (const p of l.prerequisites) { const need = byId.get(p.lessonId); if (need) add(need) }
    out.add(l)
  }
  for (const t of priorities) open.filter(l => l.task === t.task).forEach(add)
  return [...out]
}

/** The first unread lesson to read on the way to this one. `unread` comes from unreadLessons. */
function lessonFirst(l: Lesson, unread: Lesson[], from: string[] = []): Lesson {
  const need = isGuided(l) ? l.prerequisites.flatMap(p => unread.find(x => x.id === p.lessonId && !from.includes(x.id)) ?? [])[0] : undefined
  return need ? lessonFirst(need, unread, [...from, l.id]) : l
}

export type Next = { kind: 'lesson'; task: TaskPriority; lesson: Lesson } | { kind: 'weak'; task: TaskPriority }
/** The one thing to do now: the unread lesson for the top task, or else weak spots for it. With `practiceFirst`, the other way round. Null when the content has neither for any task. */
export function studyNext(data: Data & { lessons: Lesson[]; history: Pick<History, 'attempts' | 'lessons'> }, today: string, practiceFirst = false): Next | null {
  const tasks = taskPriorities(data, today), lessons = unreadLessons(data.lessons, data.history, tasks), pool = eligible(data.questions)
  for (const task of tasks) {
    const own = lessons.find(l => l.task === task.task), lesson = own && lessonFirst(own, lessons), practice = pool.some(q => q.task === task.task)
    if (lesson && !(practiceFirst && practice)) return { kind: 'lesson', task, lesson }
    if (practice) return { kind: 'weak', task }
  }
  return null
}
