import { quotas } from './diagnostic'
import { grade, isAnswered } from './grade'
import { fresh, shuffle } from './session'
import type { AreaId, ExamConfig, MockExam, MockItem, Question } from './types'

const MAX_AHEAD = 3
/** Verified mock questions no earlier exam has shown. */
export function unseenMock(questions: Question[], past: MockExam[]): Question[] {
  const seen = new Set(past.flatMap(e => e.items.map(i => i.questionId)))
  return questions.filter(q => q.pool === 'mock' && q.status === 'verified' && !seen.has(q.id))
}
/** How many more exams the unseen questions can fill in exam proportion. */
export function examsLeft(exam: ExamConfig, questions: Question[], past: MockExam[]): number {
  const unseen = unseenMock(questions, past)
  const n = Math.min(Math.floor(unseen.length / exam.items.total), ...exam.areas.map(a => Math.floor(unseen.filter(q => q.area === a.id).length / a.weight)))
  return Math.max(0, n)
}

type Unit = { key: string; questions: Question[]; seen: number }
const DRAFTS = 2000, LONGEST = 1000
/**
 * Builds one exam. `clashes` lists questions that give each other away: no two from one list should meet in an exam. A draft can avoid them now and still leave
 * too many of one list for the exams to come, so this makes drafts until one does neither, and otherwise keeps the best. Null when an area has too few questions.
 */
export function buildMock(exam: ExamConfig, questions: Question[], past: MockExam[], clashes: string[][] = [], random = Math.random): MockExam | null {
  const unitOf = new Map(questions.map(q => [q.id, q.vignetteId ?? q.id])), later = Math.max(1, examsLeft(exam, questions, past)) - 1
  const unseen = new Set(unseenMock(questions, past).map(q => unitOf.get(q.id)!)), lists = clashes.map(c => new Set(c.flatMap(id => unitOf.get(id) ?? [])))
  let best: MockExam | null = null, least = Infinity
  const began = Date.now()
  for (let n = 0; n < DRAFTS && least && (!best || Date.now() - began < LONGEST); n++) {
    const e = draft(exam, questions, past, clashes, random)
    if (!e) return null
    const here = new Set(e.items.map(i => unitOf.get(i.questionId)!))
    const cost = lists.reduce((sum, l) => {
      const now = [...l].filter(k => here.has(k)).length, left = later ? [...l].filter(k => unseen.has(k) && !here.has(k)).length : 0
      return sum + 10 * Math.max(0, now - 1) + Math.max(0, left - later)
    }, 0)
    if (cost < least) { best = e; least = cost }
  }
  return best
}
/**
 * One draft. The scored questions follow the area weights exactly, and the unscored ones come from the areas with the most to spare, so that later exams
 * stay in proportion. Questions not shown before come first. Scenarios stay whole, and every topic and task gets its share.
 */
function draft(exam: ExamConfig, questions: Question[], past: MockExam[], clashes: string[][], random: () => number): MockExam | null {
  const lastSeen = new Map<string, number>()
  past.forEach((e, at) => e.items.forEach(i => lastSeen.set(i.questionId, at + 1)))
  const byKey = new Map<string, Unit>()
  for (const q of shuffle(questions.filter(q => q.pool === 'mock' && q.status === 'verified'), random)) {
    const key = q.vignetteId ?? q.id, u = byKey.get(key) ?? { key, questions: [], seen: 0 }
    u.questions.push(q); u.seen = Math.max(u.seen, lastSeen.get(q.id) ?? 0); byKey.set(key, u)
  }
  for (const u of byKey.values()) u.questions.sort((a, b) => a.id.localeCompare(b.id))
  const enemies = new Map<string, Set<string>>(), unitOf = new Map([...byKey.values()].flatMap(u => u.questions.map(q => [q.id, u.key])))
  for (const c of clashes) {
    const keys = [...new Set(c.flatMap(id => unitOf.get(id) ?? []))]
    for (const k of keys) enemies.set(k, new Set([...(enemies.get(k) ?? []), ...keys.filter(x => x !== k)]))
  }

  const full = examsLeft(exam, questions, past), ahead = Math.min(MAX_AHEAD, Math.max(1, full))
  const areas = exam.areas.map(a => {
    const units = [...byKey.values()].filter(u => u.questions[0]!.area === a.id)
    const size = (l: Unit[]) => l.reduce((n, u) => n + u.questions.length, 0)
    return { ...a, units, size: size(units), spare: Math.max(0, size(units.filter(u => !u.seen)) - ahead * a.weight) }
  })
  const extras = exam.items.total - areas.reduce((n, a) => n + a.weight, 0)
  const spares = areas.map(a => a.spare), share = quotas(spares.some(Boolean) ? spares : areas.map(a => a.weight), extras)
  if (areas.some((a, i) => a.size < a.weight + share[i]!)) return null

  const chosen = new Map<string, Unit>()
  const clear = (u: Unit) => ![...(enemies.get(u.key) ?? [])].some(k => chosen.has(k))
  // Once questions repeat anyway, there are plenty, so one that clashes is passed over.
  let choosy = !full
  /** Takes n units spread evenly along the list. A unit that clashes gives way to its nearest neighbor. */
  const take = (list: Unit[], n: number) => {
    const left = [...list], start = random()
    const at = Array.from({ length: Math.min(n, list.length) }, (_, i) => list[Math.floor((i + start) * list.length / Math.min(n, list.length))]!)
    let got = 0
    for (const want of at) {
      const from = list.indexOf(want)
      const near = left.filter(u => !chosen.has(u.key)).sort((a, b) => Math.abs(list.indexOf(a) - from) - Math.abs(list.indexOf(b) - from))
      const u = near.find(clear) ?? (choosy ? undefined : near[0])
      if (u) { chosen.set(u.key, u); left.splice(left.indexOf(u), 1); got++ }
    }
    return got
  }
  // In that case scenarios go first, because a single question is easier to pass over than a whole scenario.
  if (choosy) for (const a of areas) {
    const l = shuffle(a.units.filter(u => u.questions.length > 1), random).sort((x, y) => x.seen - y.seen), u = l.find(clear) ?? l[0]
    if (u) chosen.set(u.key, u)
  }
  const scored = new Set<string>()
  for (const [i, a] of areas.entries()) {
    let need = a.weight + share[i]! - [...chosen.values()].filter(u => a.units.includes(u)).reduce((n, u) => n + u.questions.length, 0)
    const tiers = [...new Set(a.units.map(u => u.seen))].sort((x, y) => x - y)
    // Unseen first, then what was shown longest ago.
    for (const [t, seen] of tiers.entries()) {
      const tier = a.units.filter(u => u.seen === seen), scenarios = tier.filter(u => u.questions.length > 1), single = tier.filter(u => u.questions.length === 1)
      const some = (l: Unit[]) => l.length ? Math.max(1, Math.round(l.length / (t ? 1 : ahead))) : 0
      if (!choosy && (!t || scenarios.length && ![...chosen.values()].some(u => u.questions.length > 1 && u.questions[0]!.area === a.id))) {
        for (const u of shuffle(scenarios, random).sort((x, y) => Number(clear(y)) - Number(clear(x))).slice(0, t ? 1 : some(scenarios))) if (u.questions.length <= need) { chosen.set(u.key, u); need -= u.questions.length }
      }
      for (const topic of new Set(single.flatMap(u => u.questions[0]!.topic ?? []))) {
        const l = single.filter(u => u.questions[0]!.topic === topic)
        need -= take(l, Math.min(need, some(l)))
      }
      const rest = (l: Unit[]) => l.filter(u => !chosen.has(u.key)).sort((x, y) => `${x.questions[0]!.task} ${x.questions[0]!.type}`.localeCompare(`${y.questions[0]!.task} ${y.questions[0]!.type}`))
      need -= take(rest(single.filter(u => !u.questions[0]!.topic)), need)
      if (need) need -= take(rest(single), need)
      if (!need) break
    }
    if (need && choosy) {
      choosy = false
      need -= take(a.units.filter(u => u.questions.length === 1 && !chosen.has(u.key)).sort((x, y) => x.seen - y.seen), need)
      choosy = true
    }
    if (need) return null
    const mine = [...chosen.values()].filter(u => a.units.includes(u))
    // The questions that do not count are single ones, picked at random.
    const free = new Set(shuffle(mine.filter(u => u.questions.length === 1), random).slice(0, share[i]!).map(u => u.key))
    for (const u of mine) if (!free.has(u.key)) u.questions.forEach(q => scored.add(q.id))
  }
  const items: MockItem[] = shuffle([...chosen.values()], random).flatMap(u => u.questions).map(q => ({ ...fresh(q, random), scored: scored.has(q.id) }))
  return at({ id: crypto.randomUUID(), startedAt: new Date().toISOString(), minutes: exam.minutes, secondsLeft: exam.minutes * 60, index: 0, breaks: 0, leaves: 0,
    repeated: items.filter(i => lastSeen.has(i.questionId)).length, items }, 0)
}

const swap = (e: MockExam, i: number, change: Partial<MockItem>): MockExam => ({ ...e, items: e.items.map((it, k) => k === i ? { ...it, ...change } : it) })
/** The place after the last question is the overview. */
export const inOverview = (e: MockExam) => e.index >= e.items.length
/** Opens a question, or the overview. A locked question cannot be opened. */
export function at(e: MockExam, index: number): MockExam {
  if (index >= e.items.length) return { ...e, index: e.items.length }
  return index < 0 || e.items[index]!.locked ? e : { ...(e.items[index]!.viewed ? e : swap(e, index, { viewed: true })), index }
}
/** The nearest question that can still be opened, going forward or back. Going forward ends at the overview. */
export function step(e: MockExam, by: 1 | -1): number | null {
  for (let i = e.index + by; i >= 0 && i < e.items.length; i += by) if (!e.items[i]!.locked) return i
  return by > 0 ? e.items.length : null
}
export const update = (e: MockExam, change: Partial<Pick<MockItem, 'response' | 'flagged'>>): MockExam => inOverview(e) || e.items[e.index]!.locked ? e : swap(e, e.index, change)

/** After a break, everything seen so far is locked, flagged questions included. */
function lock(e: MockExam): MockExam {
  const items = e.items.map(i => i.viewed ? { ...i, locked: true } : i), next = items.findIndex(i => !i.locked)
  return { ...e, items, index: next < 0 ? items.length : next, onBreak: true }
}
/** The clock keeps running on a break. */
export const takeBreak = (e: MockExam): MockExam => ({ ...lock(e), breaks: e.breaks + 1 })
/** Leaving stops the clock, which the real exam never does, so it is counted. */
export const leave = (e: MockExam): MockExam => ({ ...lock(e), leaves: e.leaves + 1 })
export const resume = (e: MockExam): MockExam => at({ ...e, onBreak: undefined }, e.index)

/** Runs the clock. Time counts toward the open question, if there is one. */
export function tick(e: MockExam, seconds: number): MockExam {
  const used = Math.min(seconds, e.secondsLeft), now = { ...e, secondsLeft: e.secondsLeft - used }
  return e.onBreak || inOverview(e) ? now : swap(now, e.index, { seconds: e.items[e.index]!.seconds + used })
}

/** Fits an open exam to the current questions. One that was removed is dropped. One that changed is asked afresh, even if it was locked. */
export function refit(e: MockExam, all: Map<string, Question>): MockExam {
  const here = e.items[e.index]?.questionId
  const items = e.items.filter(i => all.has(i.questionId)).map(i => {
    const q = all.get(i.questionId)!
    return q.revision === i.revision ? i : { ...i, ...fresh(q), seconds: i.seconds, locked: false, viewed: i.questionId === here }
  })
  const index = items.findIndex(i => i.questionId === here)
  return { ...e, items, index: index < 0 ? items.length : index }
}

/** Grades the whole exam. An unanswered question counts as wrong. */
export function finish(e: MockExam, all: Map<string, Question>, now = new Date()): MockExam {
  return { ...e, onBreak: undefined, finishedAt: now.toISOString(), items: e.items.map(i => {
    const q = all.get(i.questionId)!, answered = isAnswered(q, i.response)
    return { ...i, answered, correct: answered && grade(q, i.response) }
  }) }
}

export interface Tally { right: number; total: number }
export interface MockResult {
  scored: Tally
  areas: (Tally & { area: AreaId; name: string; weight: number })[]
  /** Every question, scored or not, by task. Weakest first */
  tasks: (Tally & { task: string; name: string })[]
  types: (Tally & { type: Question['type'] })[]
  topics: Record<string, Tally>
  unanswered: number; flagged: number; usedMinutes: number
  /** Seconds for each question that was opened */
  average: number
}
export function result(e: MockExam, exam: ExamConfig, questions: Question[]): MockResult {
  const byId = new Map(questions.map(q => [q.id, q])), list = e.items.flatMap(i => { const q = byId.get(i.questionId); return q ? [{ i, q }] : [] })
  const tally = (l: typeof list): Tally => ({ right: l.filter(x => x.i.correct).length, total: l.length })
  const opened = e.items.filter(i => i.viewed), topics = new Set(list.flatMap(x => x.q.topic ?? []))
  return {
    scored: { right: e.items.filter(i => i.scored && i.correct).length, total: e.items.filter(i => i.scored).length },
    areas: exam.areas.map(a => ({ area: a.id, name: a.name, weight: a.weight, ...tally(list.filter(x => x.i.scored && x.q.area === a.id)) })),
    tasks: exam.areas.flatMap(a => a.tasks).map(t => ({ task: t.id, name: t.name, ...tally(list.filter(x => x.q.task === t.id)) })).filter(t => t.total).sort((a, b) => a.right / a.total - b.right / b.total || b.total - a.total),
    types: (['multiple_choice', 'fill_blank', 'hot_spot', 'drag_place'] as const).map(type => ({ type, ...tally(list.filter(x => x.q.type === type)) })).filter(t => t.total),
    topics: Object.fromEntries([...topics].map(t => [t, tally(list.filter(x => x.q.topic === t))])),
    unanswered: e.items.filter(i => !i.answered).length, flagged: e.items.filter(i => i.flagged).length,
    usedMinutes: Math.round((e.minutes * 60 - e.secondsLeft) / 60), average: opened.length ? Math.round(opened.reduce((n, i) => n + i.seconds, 0) / opened.length) : 0
  }
}
