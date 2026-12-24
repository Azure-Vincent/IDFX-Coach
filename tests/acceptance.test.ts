// Stage 6: scoring, timing, weighting and scheduling, checked on the real content against rules written out again here, not against the app's own helpers.
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { queue, review } from '../src/core/cards'
import { localDay } from '../src/core/dates'
import { pickDiagnostic } from '../src/core/diagnostic'
import { grade } from '../src/core/grade'
import { areaMastery, pickWeak, readiness, taskPriorities } from '../src/core/mastery'
import { clearedMistakes, openMistakes } from '../src/core/mistakes'
import { at, buildMock, finish, leave, result, resume, step, takeBreak, tick, update } from '../src/core/mock'
import { buildPlan } from '../src/core/plan'
import type { Attempt, ExamConfig, Flashcard, History, Lesson, MockExam, Question, Rating, Response } from '../src/core/types'
import { Store } from '../src/main/db'

const read = (f: string) => JSON.parse(readFileSync(f, 'utf8')), folder = (d: string) => readdirSync(`content/${d}`).flatMap(f => read(`content/${d}/${f}`))
const exam: ExamConfig = read('config/exam.json'), clashes: string[][] = read('content/mock-clashes.json')
const bank: Question[] = folder('questions'), byId = new Map(bank.map(q => [q.id, q])), live = bank.filter(q => q.status === 'verified')
const cards: Flashcard[] = folder('flashcards'), lessons: Lesson[] = folder('lessons').filter((l: Lesson) => l.status === 'verified')
const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 }
const WEIGHTS = { EC: 14, PD: 15, PR: 16, SP: 19, FF: 16, SC: 20 } as Record<string, number>
const none = (): History => ({ attempts: [], causes: {}, cards: {}, cardReviews: [], lessons: {}, confused: {}, mocks: [], drills: [] })
const count = <T>(l: T[], f: (x: T) => boolean) => l.filter(f).length
/** Calendar day n of a run that starts on 1 October 2026, at a local hour. The run crosses both clock changes. */
const when = (n: number, hour = 9) => new Date(2026, 9, 1 + n, hour)
vi.setConfig({ testTimeout: 60_000 })
const zone = process.env.TZ
afterEach(() => { if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone })

/** Every answer that is right, and a set that is wrong, read straight from the content file */
function answers(q: Question): { right: Response[]; wrong: Response[] } {
  if (q.type === 'multiple_choice') return { right: [{ optionId: q.answer.optionId }], wrong: [{}, ...q.options!.filter(o => o.id !== q.answer.optionId).map(o => ({ optionId: o.id }))] }
  if (q.type === 'hot_spot') return { right: [{ targetId: q.answer.targetId }], wrong: [{}, ...q.exhibit!.targets!.filter(t => t.id !== q.answer.targetId).map(t => ({ targetId: t.id }))] }
  if (q.type === 'fill_blank') {
    const v = q.answer.value!, t = q.answer.tolerance ?? 0, out = Math.max(t, Math.abs(v) * 0.001) + 0.01
    return { right: [v, v - t, v + t].map(x => ({ text: String(x) })).concat({ text: ` ${v.toLocaleString('en-US', { maximumFractionDigits: 10 })} ` }), wrong: [{}, { text: '' }, { text: 'abc' }, { text: String(v + t + out) }, { text: String(v - t - out) }, { text: `${v} ${v}` }] }
  }
  const p = q.answer.placements!, keys = Object.keys(p), wrong: Response[] = [{}]
  for (const a of keys) { const less = { ...p }; delete less[a]; wrong.push({ placements: less }); for (const b of keys) if (a < b) wrong.push({ placements: { ...p, [a]: p[b]!, [b]: p[a]! } }) }
  return { right: [{ placements: { ...p } }], wrong }
}

describe('scoring', () => {
  it('marks every right and wrong answer of every live question', () => {
    expect(live.length).toBeGreaterThan(1000); let checked = 0
    for (const q of live) { const { right, wrong } = answers(q); for (const r of right) { expect(grade(q, r), `${q.id} ${JSON.stringify(r)}`).toBe(true); checked++ } for (const r of wrong) { expect(grade(q, r), `${q.id} ${JSON.stringify(r)}`).toBe(false); checked++ } }
    expect(checked).toBeGreaterThan(5000)
  })
  it('adds up 30 random exams, on screen and in the progress file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'idfx-')), store = new Store(join(dir, 'p.db')); let stored = 0
    for (let n = 1; n <= 30; n++) {
      const random = seeded(n), truth = new Map<string, boolean | null>()
      let e = buildMock(exam, bank, [], clashes, random)!
      e.items.forEach((item, i) => {
        const q = byId.get(item.questionId)!, { right, wrong } = answers(q), luck = random(); e = at(e, i)
        if (luck < 0.1) { truth.set(q.id, null); return }
        const ok = luck < 0.7, full = wrong.filter(r => Object.keys(r).length && r.text !== '' && r.text !== 'abc' && !r.text?.includes(' ') && (!r.placements || Object.keys(r.placements).length === Object.keys(q.answer.placements!).length))
        e = update(e, { response: ok ? right[0]! : full[0]! }); truth.set(q.id, ok)
      })
      const done = finish(e, byId), r = result(done, exam, bank), scored = done.items.filter(i => i.scored)
      const score = count(scored, i => truth.get(i.questionId) === true)
      expect(r.scored).toEqual({ right: score, total: 100 }); expect(r.unanswered).toBe(count([...truth.values()], x => x === null))
      for (const a of r.areas) { const mine = scored.filter(i => byId.get(i.questionId)!.area === a.area); expect(a.total).toBe(WEIGHTS[a.area]); expect(a.right).toBe(count(mine, i => truth.get(i.questionId) === true)) }
      const id = `${done.id}-${n}`; store.finishMock({ ...done, id }, byId); stored += 115 - r.unanswered
      const saved = store.history().attempts; expect(saved.length).toBe(stored); for (const a of saved.slice(-(115 - r.unanswered))) expect(a.correct).toBe(truth.get(a.questionId))
    }
    store.close(); rmSync(dir, { recursive: true, maxRetries: 5 })
  })
  it('gives a wider range for less evidence, and never a scaled score', () => {
    const first = (n: number) => ({ exam, questions: bank, history: { attempts: Object.keys(WEIGHTS).flatMap(a => live.filter(q => q.area === a).slice(0, n).map((q, i) => ({ questionId: q.id, area: a, mode: 'practice', correct: i % 10 < 7, confidence: 'fairly', seconds: 60, at: when(0).toISOString(), day: '2026-10-01' }) as Attempt)) } })
    const few = readiness(first(10)).range!, many = readiness(first(60)).range!
    expect(few.high - few.low).toBeGreaterThan(many.high - many.low); for (const r of [few, many]) { expect(r.low).toBeLessThan(70); expect(r.high).toBeGreaterThan(70); expect(r.high).toBeLessThanOrEqual(100) }
  })
})

describe('timing', () => {
  it('spends exactly three hours, however it is divided', () => {
    for (let n = 1; n <= 20; n++) {
      const random = seeded(n); let e: MockExam = buildMock(exam, bank, [], clashes, random)!, used = 0, away = 0
      expect(e.secondsLeft).toBe(3 * 60 * 60)
      while (e.secondsLeft) {
        const s = 1 + Math.floor(random() * 80), real = Math.min(s, e.secondsLeft), open = !e.onBreak && e.index < e.items.length
        e = tick(e, s); used += real; if (!open) away += real
        expect(e.secondsLeft).toBe(10800 - used); expect(e.items.reduce((t, i) => t + i.seconds, 0)).toBe(used - away)
        const x = random()
        if (e.onBreak) e = resume(e); else if (x < 0.02) e = takeBreak(e); else if (x < 0.03) e = leave(e); else { const to = step(e, x < 0.1 ? -1 : 1); if (to !== null) e = at(e, to) }
      }
      expect(tick(e, 10).secondsLeft).toBe(0)
    }
  })
})

describe('weighting', () => {
  it('uses the blueprint weights', () => { expect(Object.fromEntries(exam.areas.map(a => [a.id, a.weight]))).toEqual(WEIGHTS); expect(exam.areas.flatMap(a => a.tasks)).toHaveLength(16) })
  it('follows the config file when a weight changes', () => {
    const other = structuredClone(exam); for (const a of other.areas) { if (a.id === 'EC') a.weight = 18; if (a.id === 'SC') a.weight = 16 }
    const e = buildMock(other, bank, [], clashes, seeded(5))!; const n = (id: string) => count(e.items, i => i.scored && byId.get(i.questionId)!.area === id)
    expect([n('EC'), n('SC'), n('SP')]).toEqual([18, 16, 19]); expect(e.items).toHaveLength(115)
  })
  it('keeps the diagnostic within one question of the exam shares', () => {
    for (let s = 1; s <= 30; s++) { const d = pickDiagnostic(exam, bank, none(), seeded(s)); expect(d).toHaveLength(30); for (const [a, w] of Object.entries(WEIGHTS)) expect(Math.abs(count(d, q => q.area === a) - 30 * w / 100)).toBeLessThan(1); expect(new Set(d.map(q => q.task)).size).toBe(16) }
  })
  it('spends practice time by exam weight when nothing is known, within 3 points', () => {
    const tasks = taskPriorities({ exam, questions: bank, history: { attempts: [] } }, '2026-10-01'), p = buildPlan({ today: '2026-10-01', testDate: '2027-06-01', weeklyHours: 8, lessons: [], tasks })
    if (p.status !== 'ok') throw new Error(p.status)
    const spent = p.weeks.flatMap(w => w.items).filter(i => i.kind === 'practice'), all = spent.reduce((n, i) => n + i.minutes, 0)
    for (const [a, w] of Object.entries(WEIGHTS)) expect(Math.abs(100 * spent.filter(i => i.task.startsWith(a)).reduce((n, i) => n + i.minutes, 0) / all - w), a).toBeLessThan(3)
  })
  it('moves weak spots toward an area the learner keeps missing, and away again once it is learned', () => {
    const random = seeded(3), history = none(), today = '2026-10-10'
    const add = (area: string, n: number, ok: boolean, day: string) => live.filter(q => q.area === area && q.pool === 'practice').slice(0, n).forEach(q => history.attempts.push({ questionId: q.id, area: q.area, mode: 'practice', correct: ok, confidence: 'certain', seconds: 50, at: `${day}T12:00:00Z`, day }))
    const share = () => { let n = 0; for (let i = 0; i < 60; i++) n += count(pickWeak({ exam, questions: bank, history }, today, { count: 10, random }), q => q.area === 'PD'); return n / 600 }
    for (const a of Object.keys(WEIGHTS)) add(a, 20, a !== 'PD', '2026-10-05'); const missed = share()
    add('PD', 20, true, '2026-10-06'); add('PD', 20, true, '2026-10-07'); add('PD', 20, true, '2026-10-07'); add('EC', 20, false, '2026-10-07'); const learned = share()
    expect(missed).toBeGreaterThan(0.25); expect(learned).toBeLessThan(missed * 0.7)
    expect(areaMastery({ exam, questions: bank, history }, today).map(m => m.area)).toHaveLength(6)
  })
})

// New York changes its clocks twice in this run, Auckland changes them the other way, Kolkata never does, and its offset is a half hour.
for (const tz of ['America/New_York', 'Pacific/Auckland', 'Asia/Kolkata', 'America/Los_Angeles']) describe(`scheduling over seven months in ${tz}`, () => {
  it('shows every card, keeps the daily limit, and loses none before the test', () => {
    process.env.TZ = tz; expect(new Date(2026, 6, 1).getTimezoneOffset()).toBe({ 'America/New_York': 240, 'Pacific/Auckland': -720, 'Asia/Kolkata': -330, 'America/Los_Angeles': 420 }[tz])
    const random = seeded(tz.length), test = localDay(when(210)); let h = none(); const live = cards.filter(c => c.status === 'verified')
    for (let d = 0; d < 210; d++) {
      if (random() < 0.15) continue // a day off
      const today = localDay(when(d)), known = new Set(Object.keys(h.cards)); let now = when(d, 8 + Math.floor(random() * 15)), shown = 0
      for (let next = queue(live, h, now, 10, undefined, test)[0]; next; next = queue(live, h, now, 10, undefined, test)[0]) {
        const was = h.cards[next.id], x = random(), rating: Rating = x < 0.1 ? 'again' : x < 0.25 ? 'hard' : x < 0.9 ? 'good' : 'easy'
        const s = review(was, next.id, rating, now, test); expect(Date.parse(s.due)).toBeGreaterThan(now.getTime()); expect(localDay(new Date(s.due)) <= test, `${next.id} due ${s.due}`).toBe(true)
        h = { ...h, cards: { ...h.cards, [next.id]: s }, cardReviews: [...h.cardReviews, { cardId: next.id, rating, at: now.toISOString(), day: today }] }
        now = new Date(now.getTime() + 20_000); if (++shown > 1000) throw new Error('a sitting that never ends')
      }
      expect(count(Object.keys(h.cards), id => !known.has(id))).toBeLessThanOrEqual(10)
      // At the end of a sitting nothing from today or earlier is left over.
      for (const c of Object.values(h.cards)) expect(localDay(new Date(c.due)) > today || Date.parse(c.due) > now.getTime()).toBe(true)
    }
    expect(Object.keys(h.cards)).toHaveLength(live.length)
  })
  it('clears a mistake only after right answers on three different days', () => {
    process.env.TZ = tz; const random = seeded(tz.length + 9), some = live.filter(q => q.pool === 'practice').slice(0, 40); const h = none()
    for (let d = 0; d < 60; d++) {
      for (const q of some) if (random() < 0.3) for (let k = 0; k <= random() * 2; k++) { const t = when(d, 7 + k * 8); h.attempts.push({ questionId: q.id, area: q.area, mode: 'practice', correct: random() < 0.75, confidence: 'fairly', seconds: 40, at: t.toISOString(), day: localDay(t) }) }
      const today = localDay(when(d)), open = new Map(openMistakes(bank, h, today).map(m => [m.question.id, m])), cleared = new Set(clearedMistakes(bank, h, today).map(c => c.question.id))
      for (const q of some) {
        const mine = h.attempts.filter(a => a.questionId === q.id), last = mine.findLastIndex(a => !a.correct)
        const days = new Set(mine.slice(last + 1).filter(a => a.day !== mine[last]?.day).map(a => a.day)).size
        expect(open.has(q.id), `${q.id} day ${d}`).toBe(last >= 0 && days < 3); expect(cleared.has(q.id)).toBe(last >= 0 && days >= 3)
        const latest = mine.at(-1); if (open.has(q.id)) expect(open.get(q.id)!.dueOn > today, q.id).toBe(latest!.day === today)
      }
    }
  })
  it('plans every day once, inside the weekly hours, with mocks in the last two weeks', () => {
    process.env.TZ = tz; const tasks = taskPriorities({ exam, questions: bank, history: { attempts: [] } }, '2026-10-01')
    for (const days of [1, 5, 14, 15, 30, 61, 120, 200, 270]) for (const hours of [1, 4, 10, 25]) {
      const testDate = localDay(when(days)), p = buildPlan({ today: localDay(when(0)), testDate, weeklyHours: hours, lessons, tasks }); if (p.status !== 'ok') throw new Error(p.status)
      const covered: string[] = []; for (const w of p.weeks) for (let t = new Date(`${w.start}T12:00:00`); localDay(t) <= w.end; t.setDate(t.getDate() + 1)) covered.push(localDay(t))
      expect(covered).toEqual(Array.from({ length: days }, (_, i) => localDay(when(i))))
      const planned = p.weeks.reduce((n, w) => n + w.minutes, 0), budget = days * hours * 60 / 7
      // A lesson may start with half of its time left, and practice is given in steps of five minutes.
      expect(planned, `${days} days, ${hours} h`).toBeLessThanOrEqual(budget + 10); if (hours >= 4) expect(planned).toBeGreaterThan(budget - 15)
      const final = localDay(when(days - 14)); for (const w of p.weeks) if (w.items.some(i => i.kind === 'mock')) expect(w.end >= final).toBe(true)
      expect(p.mocks).toBeLessThanOrEqual(3); const l = p.weeks.flatMap(w => w.items).flatMap(i => i.kind === 'lesson' ? [i.lessonId] : []); expect(l).toEqual(lessons.slice(0, l.length).map(x => x.id)); expect(l.length + p.unplaced).toBe(lessons.length)
    }
  })
})
