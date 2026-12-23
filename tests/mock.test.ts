import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cleared, press } from '../src/core/calculator'
import { at, buildMock, examsLeft, finish, inOverview, leave, refit, result, resume, step, takeBreak, tick, update } from '../src/core/mock'
import { wallPlans } from '../src/core/topics'
import type { ExamConfig, MockExam, Question } from '../src/core/types'

const read = (f: string) => JSON.parse(readFileSync(f, 'utf8'))
const exam: ExamConfig = read('config/exam.json'), clashes: string[][] = read('content/mock-clashes.json')
const bank: Question[] = readdirSync('content/questions').flatMap(f => read(`content/questions/${f}`)), byId = new Map(bank.map(q => [q.id, q]))
const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 }
const area = (e: MockExam, id: string, scored = true) => e.items.filter(i => (!scored || i.scored) && byId.get(i.questionId)!.area === id).length
const done = (e: MockExam) => finish(e, byId)

describe('exam assembly, with the real question bank', () => {
  const runs = Array.from({ length: 25 }, (_, n) => { const past: MockExam[] = [], r = seeded(n + 1); for (let i = 0; i < 4; i++) past.push(done(buildMock(exam, bank, past, clashes, r)!)); return past })
  it('has 115 questions, 100 of them scored in exact exam proportion', () => {
    for (const e of runs.flat()) {
      expect(e.items).toHaveLength(115); expect(new Set(e.items.map(i => i.questionId)).size).toBe(115)
      expect(exam.areas.map(a => area(e, a.id))).toEqual(exam.areas.map(a => a.weight))
    }
  })
  it('uses only verified mock questions', () => expect(runs.flat().flatMap(e => e.items).every(i => byId.get(i.questionId)!.pool === 'mock' && byId.get(i.questionId)!.status === 'verified')).toBe(true))
  it('gives three exams without a repeat, and repeats only in the fourth', () => {
    for (const past of runs) {
      expect(past.map((_, n) => examsLeft(exam, bank, past.slice(0, n)))).toEqual([3, 2, 1, 0])
      expect(past.slice(0, 3).map(e => e.repeated)).toEqual([0, 0, 0]); expect(past[3]!.repeated).toBeGreaterThan(100)
    }
  })
  it('never puts questions that give each other away in one exam', () => {
    const bad = runs.flatMap((past, r) => past.flatMap((e, n) => { const ids = new Set(e.items.map(i => i.questionId)); return clashes.filter(c => c.filter(id => ids.has(id)).length > 1).map(c => `run ${r} exam ${n + 1} ${c}`) }))
    expect(bad).toEqual([])
  })
  it('keeps every scenario whole, together and in order, with at least one in each area', () => {
    for (const e of runs.flat()) {
      const q = e.items.map(i => byId.get(i.questionId)!), groups = new Set(q.flatMap(x => x.vignetteId ?? []))
      for (const v of groups) expect(q.map(x => x.id).join()).toContain(bank.filter(x => x.vignetteId === v).map(x => x.id).sort().join())
      expect(new Set(q.filter(x => x.vignetteId).map(x => x.area)).size).toBe(6)
    }
  })
  it('has every task and question type in each exam, and floor plans about walls', () => {
    for (const e of runs.flat()) {
      const q = e.items.map(i => byId.get(i.questionId)!)
      expect(new Set(q.map(x => x.task)).size).toBe(16); expect(new Set(q.map(x => x.type)).size).toBe(4)
      if (bank.some(x => x.pool === 'mock' && x.topic && x.status === 'verified')) expect(q.filter(x => x.topic === 'wall_removal').length).toBeGreaterThanOrEqual(3)
    }
  })
  it('gives nothing when an area is short', () => expect(buildMock(exam, bank.filter(q => q.area !== 'EC'), [])).toBeNull())
})

describe('taking an exam', () => {
  const start = buildMock(exam, bank, [], clashes, seeded(7))!
  it('opens on the first question with three hours', () => { expect(start.items[0]!.viewed).toBe(true); expect(start.secondsLeft).toBe(10800) })
  it('counts time on the open question, and never below zero', () => {
    const e = tick(tick(start, 40), 5); expect(e.secondsLeft).toBe(10755); expect(e.items[0]!.seconds).toBe(45)
    expect(tick({ ...e, secondsLeft: 3 }, 60).secondsLeft).toBe(0)
  })
  it('locks what was seen after a break, flagged or not, and goes on at the next new question', () => {
    let e = update(at(at(start, 4), 1), { flagged: true })
    e = tick(takeBreak(e), 60)
    expect(e.secondsLeft).toBe(10740); expect(e.items.map((i, k) => i.locked ? k : -1).filter(k => k >= 0)).toEqual([0, 1, 4])
    e = resume(e)
    expect(e.index).toBe(2); expect(at(e, 1)).toBe(e); expect(step(e, -1)).toBeNull(); expect(step(at(e, 3), 1)).toBe(5); expect(step(at(e, 114), 1)).toBe(115)
    expect(update({ ...e, index: 1 }, { flagged: false }).items[1]!.flagged).toBe(true)
  })
  it('counts each time the learner leaves', () => expect(leave(leave(start))).toMatchObject({ leaves: 2, breaks: 0, onBreak: true }))
  it('goes to the overview when nothing is left to open', () => { let e = start; for (let i = 0; i < 115; i++) e = at(e, i); expect(inOverview(resume(takeBreak(e)))).toBe(true) })
  it('asks a changed question afresh and drops a removed one', () => {
    const [a, b] = start.items, map = new Map(byId); map.delete(a!.questionId); map.set(b!.questionId, { ...byId.get(b!.questionId)!, revision: 99 })
    const e = refit({ ...start, index: 1, items: start.items.map(i => ({ ...i, response: { optionId: 'a' } })) }, map)
    expect(e.items).toHaveLength(114); expect(e.index).toBe(0); expect(e.items[0]).toMatchObject({ revision: 99, response: {} })
  })
  it('opens a changed question again if it was locked, so that it can be answered', () => {
    const b = start.items[1]!, e = refit(leave(at(start, 1)), new Map(byId).set(b.questionId, { ...byId.get(b.questionId)!, revision: 99 }))
    expect(e.items[0]!.locked).toBe(true); expect(at(resume(e), 1).index).toBe(1)
  })
})

describe('results', () => {
  const answer = (q: Question) => q.type === 'multiple_choice' ? { optionId: q.answer.optionId } : q.type === 'hot_spot' ? { targetId: q.answer.targetId } : q.type === 'fill_blank' ? { text: String(q.answer.value) } : { placements: q.answer.placements }
  const start = buildMock(exam, bank, [], clashes, seeded(3))!
  it('gives 100 of 100 for every right answer', () => {
    const r = result(done({ ...start, items: start.items.map(i => ({ ...i, response: answer(byId.get(i.questionId)!) })) }), exam, bank)
    expect(r.scored).toEqual({ right: 100, total: 100 }); expect(r.areas.map(a => a.right)).toEqual([14, 15, 16, 19, 16, 20]); expect(r.unanswered).toBe(0)
  })
  it('counts only scored questions, and an unanswered one as wrong', () => {
    const r = result(done({ ...start, secondsLeft: 600, items: start.items.map(i => i.scored ? i : { ...i, response: answer(byId.get(i.questionId)!) }) }), exam, bank)
    expect(r).toMatchObject({ scored: { right: 0, total: 100 }, unanswered: 100, usedMinutes: 170 }); expect(r.tasks.reduce((n, t) => n + t.right, 0)).toBe(15)
  })
})

it('practices new and missed wall plans first, from easy to hard', () => {
  const all = Array.from({ length: 9 }, (_, i) => ({ id: `W${i}`, topic: 'wall_removal', pool: 'practice', status: 'verified', difficulty: 3 - i % 3 }) as unknown as Question)
  const got = wallPlans([...all, { ...all[0]!, id: 'M', pool: 'mock' }], { attempts: [0, 1, 2, 3].map(i => ({ questionId: `W${i}`, correct: i !== 2 })) as never })
  expect(got.map(q => q.id).sort()).toEqual(['W2', 'W4', 'W5', 'W6', 'W7', 'W8']); expect(got.map(q => q.difficulty)).toEqual([1, 1, 1, 2, 2, 3])
})

describe('calculator', () => {
  const keys = (s: string) => [...s].reduce(press, cleared).shown
  it.each([['12*14=', '168'], ['2+3*4=', '20'], ['7/2=', '3.5'], ['0.1+0.2=', '0.3'], ['5+-3=', '2'], ['1/0=', 'Error'], ['1/0=5', '5'], ['3.5.2', '3.52'], ['12c', '0'], ['9=4', '4'], ['10-20=', '-10'], ['1234567890123', '123456789012']])('%s gives %s', (k, v) => expect(keys(k)).toBe(v))
  it('deletes one digit', () => expect(press(press(press(cleared, '4'), '2'), 'Backspace').shown).toBe('4'))
})
