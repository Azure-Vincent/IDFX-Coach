import { describe, expect, it } from 'vitest'
import { areaMastery, pace, pickWeak, readiness, reasons, studyNext, taskPriorities, unreadLessons, weakPool } from '../src/core/mastery'
import { addDays, daysBetween, localDay } from '../src/core/dates'
import type { AreaId, Attempt, ExamConfig, Lesson, Question } from '../src/core/types'
import config from '../config/exam.json'

const exam = config as unknown as ExamConfig, today = '2027-01-31'
const q = (id: string, task: string, x: Partial<Question> = {}): Question => ({ id, revision: 1, area: task.slice(0, 2) as AreaId, task, type: 'multiple_choice', difficulty: 1, skill: 'apply', pool: 'practice', stem: '', answer: {}, explanation: '', usesCodeValue: false, sources: [], status: 'verified', ...x })
const a = (questionId: string, correct: boolean, ago = 0, x: Partial<Attempt> = {}): Attempt => ({ questionId, area: 'EC', mode: 'practice', correct, confidence: 'fairly', seconds: 60, at: '', day: addDays(today, -ago), ...x })
const tasks = exam.areas.flatMap(x => x.tasks.map(t => t.id))
const bank = tasks.flatMap(t => Array.from({ length: 12 }, (_, i) => q(`${t}-${String(i).padStart(2, '0')}`, t)))
const data = (attempts: Attempt[], questions = bank) => ({ exam, questions, history: { attempts } })
const area = (id: AreaId, d: ReturnType<typeof data>) => areaMastery(d, today).find(x => x.area === id)!
const times = (n: number, f: (i: number) => Attempt) => Array.from({ length: n }, (_, i) => f(i))
const lesson = (task: string, x: Partial<Lesson> = {}) => ({ id: `L-${task}`, revision: 1, area: task.slice(0, 2), task, title: task, minutes: 15, sources: [], status: 'verified', ...x }) as unknown as Lesson
/** A repeatable random source */
const seeded = (s: number) => () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296 }

describe('days', () => {
  it('counts calendar days across daylight saving and leap days', () => {
    expect(daysBetween('2027-03-13', '2027-03-15')).toBe(2); expect(addDays('2027-10-31', 1)).toBe('2027-11-01'); expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(localDay(new Date(2027, 0, 5, 23, 59))).toBe('2027-01-05')
  })
})

describe('mastery', () => {
  it('needs 10 answers in the area', () => {
    expect(area('EC', data(times(9, i => a(`EC.1-0${i}`, true)))).mastery).toBeNull()
    expect(area('EC', data(times(10, i => a(`EC.1-0${i}`, true)))).mastery).toBe(1)
  })
  it('halves the weight of an answer after 21 days', () =>
    expect(area('EC', data([...times(5, i => a(`EC.1-0${i}`, false, 21)), ...times(5, i => a(`EC.2-0${i}`, true))])).mastery).toBeCloseTo(2 / 3))
  it('counts harder questions more', () => {
    const hard = bank.map(x => x.task === 'EC.2' ? { ...x, difficulty: 3 as const } : x)
    expect(area('EC', data([...times(5, i => a(`EC.1-0${i}`, false)), ...times(5, i => a(`EC.2-0${i}`, true))], hard)).mastery).toBeCloseTo(0.6)
  })
  it('counts mock exam answers, and ignores removed and unverified questions', () => {
    const list = times(10, i => a(`EC.1-0${i}`, true))
    const count = (change: Partial<Question>) => area('EC', data(list, bank.map(x => ({ ...x, ...change })))).answers
    expect(count({ status: 'needs_review' })).toBe(0); expect(count({ pool: 'mock' })).toBe(10)
    expect(area('EC', data(list, [])).answers).toBe(0)
  })
  it('compares the last 14 days with the 14 before, with 5 answers in each', () => {
    const before = times(5, i => a(`EC.1-0${i}`, i < 1, 14)), now = times(5, i => a(`EC.1-0${i}`, i < 3, 13))
    expect(area('EC', data([...before, ...now])).trend).toBeCloseTo(0.4)
    expect(area('EC', data([...before.slice(1), ...now])).trend).toBeNull()
    expect(area('EC', data([...before.map(x => ({ ...x, day: addDays(today, -28) })), ...now])).trend).toBeNull()
  })
})

describe('priority', () => {
  const p = (attempts: Attempt[], task: string) => taskPriorities(data(attempts), today).find(t => t.task === task)!
  it('orders by exam weight when nothing was practiced, and shares an area between its tasks', () => {
    const list = taskPriorities(data([]), today)
    expect(list).toHaveLength(16); expect(list[0]!.area).toBe('SP')
    const sum = (id: AreaId) => list.filter(t => t.area === id).reduce((n, t) => n + t.priority, 0)
    expect(sum('SC') / sum('EC')).toBeCloseTo(20 / 14)
  })
  it('rises with misses and with time, up to a cap', () => {
    const run = (right: boolean, ago: number) => p(times(6, i => a(`EC.1-0${i}`, right, ago)), 'EC.1').priority
    expect(run(false, 1)).toBeGreaterThan(run(true, 1)); expect(run(true, 10)).toBeGreaterThan(run(true, 1))
    expect(run(true, 9999)).toBeCloseTo(p([], 'EC.1').priority)
  })
  it('gets a bounded push from confident misses until they are answered right', () => {
    const miss = (n: number, confidence: Attempt['confidence']) => times(n, i => a(`EC.1-0${i}`, false, 1, { confidence }))
    const ratio = (n: number) => p(miss(n, 'certain'), 'EC.1').priority / p(miss(n, 'guess'), 'EC.1').priority
    expect(ratio(1)).toBeCloseTo(1.125); expect(ratio(8)).toBeCloseTo(1.5)
    expect(p([...miss(1, 'certain'), a('EC.1-00', true)], 'EC.1').confidentMisses).toBe(0)
    expect(p([...miss(1, 'certain'), a('EC.1-00', false)], 'EC.1').confidentMisses).toBe(1)
    expect(p([a('EC.1-00', true), ...miss(1, 'certain')], 'EC.1').confidentMisses).toBe(1)
  })
  it('explains itself', () => {
    expect(reasons(p([], 'SP.1'))).toEqual(['You have not practiced this topic yet.', 'Space Planning is 19% of the exam.'])
    expect(reasons(p([a('SP.1-00', false, 9, { confidence: 'certain' })], 'SP.1')).join(' ')).toBe('You got 0 of 1 answer right. You were certain on 1 question you missed and have not answered right since. You last practiced it 9 days ago. Space Planning is 19% of the exam.')
  })
})

describe('readiness', () => {
  const first = (perArea: number, right: number) => exam.areas.flatMap(x => bank.filter(b => b.area === x.id).slice(0, perArea).map((b, i) => a(b.id, i < right)))
  it('says what is missing', () => {
    const r = readiness(data(first(10, 7).filter(x => !x.questionId.startsWith('EC') || x.questionId < 'EC.1-03')))
    expect(r.range).toBeNull(); expect(r.missing).toEqual({ answers: 7, areas: [{ area: 'EC', name: 'Existing Conditions', needed: 2 }] })
  })
  it('gives a range around the weighted percent', () => {
    const r = readiness(data(first(10, 7)))
    expect(r.firstAnswers).toBe(60); expect(r.range!.low).toBeGreaterThan(55); expect(r.range!.low).toBeLessThan(66); expect(r.range!.high).toBeGreaterThan(74); expect(r.range!.high).toBeLessThan(85)
  })
  it('uses only the first answer to each question', () => {
    const list = first(10, 7)
    expect(readiness(data([...list, ...list.map(x => ({ ...x, correct: true }))]))).toEqual(readiness(data(list)))
  })
  it('weights areas like the exam', () => {
    const low = (id: string) => readiness(data(first(10, 10).map(x => x.questionId.startsWith(id) ? { ...x, correct: false } : x))).range!.low
    expect(low('SC')).toBeLessThan(low('EC'))
  })
  it('stays inside 0 to 100 and never claims certainty', () => {
    const all = readiness(data(first(10, 10))).range!, none = readiness(data(first(10, 0))).range!
    expect(all.high).toBe(100); expect(all.low).toBeLessThan(97); expect(none.low).toBe(0); expect(none.high).toBeGreaterThan(3)
  })
  it('holds the true value about 90% of the time', () => {
    const random = seeded(7), truth: Record<string, number> = { EC: 0.8, PD: 0.6, PR: 0.5, SP: 0.7, FF: 0.9, SC: 0.65 }
    const real = exam.areas.reduce((n, x) => n + x.weight * truth[x.id]!, 0)
    let hit = 0
    for (let i = 0; i < 400; i++) { const r = readiness(data(first(12, 0).map(x => ({ ...x, correct: random() < truth[x.questionId.slice(0, 2)]! })))).range!; if (r.low <= real && real <= r.high) hit++ }
    expect(hit / 400).toBeGreaterThan(0.86)
  })
})

describe('pace', () => {
  it('takes its target from the exam', () => expect(pace(data([])).target).toBe(83))
  it('averages the last 50 answers without absurd times', () => {
    expect(pace(data(times(9, () => a('EC.1-00', true)))).average).toBeNull()
    const list = [...times(20, () => a('EC.1-00', true, 0, { seconds: 500 })), ...times(50, () => a('EC.1-00', true, 0, { seconds: 70 })), a('EC.1-00', true, 0, { seconds: 601 })]
    expect(pace(data(list))).toEqual({ target: 83, answers: 50, average: 70 })
  })
})

describe('weak spots', () => {
  const pick = (d: ReturnType<typeof data>, o: Parameters<typeof pickWeak>[2] = {}, runs = 40) => Array.from({ length: runs }, (_, i) => pickWeak(d, today, { ...o, random: seeded(i + 1) }))
  it('picks the count without repeats and at most 40% from one area', () => {
    for (const s of pick(data([]))) {
      expect(new Set(s.map(x => x.id)).size).toBe(10)
      for (const x of exam.areas) expect(s.filter(y => y.area === x.id).length).toBeLessThanOrEqual(4)
    }
  })
  it('goes past 40% only when no other area has questions', () => {
    const small = bank.filter(x => x.area === 'EC' || x.id === 'SP.1-00' || x.id === 'SP.1-01')
    for (const s of pick(data([], small))) { expect(s).toHaveLength(10); expect(s.filter(x => x.area === 'SP')).toHaveLength(2) }
  })
  it('favors tasks with a higher priority', () => {
    const list = tasks.filter(t => t !== 'EC.1').flatMap(t => times(12, i => a(`${t}-${String(i).padStart(2, '0')}`, true, 3)))
    const all = pick(data(list), {}, 200).flat(), share = (t: string) => all.filter(x => x.task === t).length
    expect(share('EC.1')).toBeGreaterThan(2 * share('EC.2'))
  })
  it('holds back questions answered right in the last 2 days until nothing else is left', () => {
    const two = bank.filter(x => x.task === 'EC.1').slice(0, 4)
    const d = data([a(two[0]!.id, true, 2), a(two[1]!.id, true, 3)], two)
    for (const s of pick(d, { count: 3 })) expect(s.map(x => x.id)).not.toContain(two[0]!.id)
    for (const s of pick(d)) { expect(s).toHaveLength(4); expect(s.at(-1)!.id).toBe(two[0]!.id) }
  })
  it('prefers unseen and missed questions', () => {
    const four = bank.filter(x => x.task === 'EC.1').slice(0, 4)
    for (const s of pick(data([a(four[0]!.id, true, 9), a(four[1]!.id, false, 9), a(four[2]!.id, true, 9)], four), { count: 2 })) expect(s.map(x => x.id).sort()).toEqual([four[1]!.id, four[3]!.id])
  })
  it('keeps scenarios whole and in order', () => {
    const v = [q('V-3', 'SP.1', { vignetteId: 'v' }), q('V-1', 'EC.1', { vignetteId: 'v' }), q('V-2', 'PR.1', { vignetteId: 'v' })]
    let used = 0
    for (const s of pick(data([], [...bank.filter(x => x.id.endsWith('0')), ...v]))) { const ids = s.map(x => x.id).join(); if (ids.includes('V-')) { used++; expect(ids).toContain('V-1,V-2,V-3') } }
    expect(used).toBeGreaterThan(0)
    expect(weakPool([...bank, ...v], 'EC.1').filter(x => x.vignetteId)).toHaveLength(3)
  })
  it('stays on one task when asked, and never uses mock or unverified questions', () => {
    for (const s of pick(data([]), { task: 'FF.2' })) { expect(s).toHaveLength(10); expect(s.every(x => x.task === 'FF.2')).toBe(true) }
    expect(pickWeak(data([], bank.map((x, i) => i % 2 ? { ...x, pool: 'mock' } : { ...x, status: 'needs_review' })), today)).toEqual([])
  })
})

describe('study this next', () => {
  const next = (lessons: Lesson[], questions: Question[], read: string[] = [], practiceFirst = false) =>
    studyNext({ exam, questions, lessons, history: { attempts: [], lessons: Object.fromEntries(read.map(id => [id, { lessonId: id, revision: 1, readAt: 'x' }])) } }, today, practiceFirst)
  it('offers the unread lesson for the top task, then its weak spots', () => {
    expect(next([lesson('EC.1'), lesson('SP.1')], bank)).toMatchObject({ kind: 'lesson', lesson: { id: 'L-SP.1' } })
    expect(next([lesson('SP.1')], bank, ['L-SP.1'])).toMatchObject({ kind: 'weak', task: { task: 'SP.1' } })
    expect(next([lesson('SP.1')], bank, [], true)).toMatchObject({ kind: 'weak' })
  })
  it('skips tasks with nothing to study, and admits when there is nothing at all', () => {
    expect(next([lesson('EC.2'), lesson('SP.1', { status: 'retired' })], [])).toMatchObject({ kind: 'lesson', task: { task: 'EC.2' } })
    expect(next([lesson('SP.1', { status: 'needs_review' })], [])).toBeNull()
    expect(next([], [])).toBeNull()
  })
  it('lists unread lessons by priority', () =>
    expect(unreadLessons([lesson('EC.1'), lesson('SP.2'), lesson('SC.1')], { lessons: {} }, taskPriorities(data([]), today)).map(l => l.task)).toEqual(['SP.2', 'SC.1', 'EC.1']))
})

describe('lessons that build on others', () => {
  const guided = (id: string, needs: string[] = [], x: Partial<Lesson> = {}) => ({ ...lesson(id.slice(2, 6)), id, bigIdea: 'x', prerequisites: needs.map(lessonId => ({ lessonId, reason: 'x' })), ...x }) as unknown as Lesson
  const order = (all: Lesson[], read: string[] = []) => unreadLessons(all, { lessons: Object.fromEntries(read.map(id => [id, { lessonId: id, revision: 1, readAt: 'x' }])) }, taskPriorities(data([]), today)).map(l => l.id)
  const all = [guided('L-SP.1.10', ['L-EC.1.2']), guided('L-SP.1.2'), guided('L-EC.1.1'), guided('L-EC.1.2', ['L-EC.1.1'])]
  it('puts unread prerequisites first, and sorts a task by number', () => {
    expect(order(all)).toEqual(['L-SP.1.2', 'L-EC.1.1', 'L-EC.1.2', 'L-SP.1.10'])
    expect(order(all, ['L-EC.1.1', 'L-SP.1.2'])).toEqual(['L-EC.1.2', 'L-SP.1.10'])
  })
  it('skips prerequisites under review and survives a loop', () => {
    expect(order([guided('L-SP.1.1', ['L-EC.1.1']), guided('L-EC.1.1', [], { status: 'needs_review' })])).toEqual(['L-SP.1.1'])
    expect(order([guided('L-SP.1.1', ['L-SP.1.2']), guided('L-SP.1.2', ['L-SP.1.1'])])).toHaveLength(2)
  })
})
