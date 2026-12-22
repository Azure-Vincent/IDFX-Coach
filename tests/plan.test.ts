import { describe, expect, it } from 'vitest'
import { taskPriorities } from '../src/core/mastery'
import { addDays } from '../src/core/dates'
import { buildPlan, guidebookPages, isDate, monday, type Plan, type PlanInput } from '../src/core/plan'
import type { ExamConfig, Lesson } from '../src/core/types'
import config from '../config/exam.json'

const exam = config as unknown as ExamConfig, today = '2027-01-06' // a Wednesday
const tasks = taskPriorities({ exam, questions: [], history: { attempts: [] } }, today)
const lessons = tasks.map(t => ({ id: `L-${t.task}`, title: t.name, minutes: 20, sources: [{ id: 'CG', title: '', page: '99-113' }] }) as unknown as Lesson)
type Ok = Extract<Plan, { status: 'ok' }>
const plan = (x: Partial<PlanInput>) => buildPlan({ today, weeklyHours: 7, lessons: [], tasks, ...x }) as Ok
const kinds = (p: Ok) => p.weeks.flatMap(w => w.items.map(i => i.kind))
const total = (p: Ok) => p.weeks.reduce((n, w) => n + w.minutes, 0)

describe('dates', () => {
  it('finds Monday and rejects dates that do not exist', () => {
    expect(monday(today)).toBe('2027-01-04'); expect(monday('2027-01-10')).toBe('2027-01-04'); expect(monday('2027-01-11')).toBe('2027-01-11')
    expect(isDate('2027-02-29')).toBe(false); expect(isDate('2028-02-29')).toBe(true); expect(isDate('soon')).toBe(false); expect(isDate(undefined)).toBe(false)
  })
})

describe('states without a plan', () => {
  it.each([[{}, 'no_date'], [{ testDate: '2027-13-40' }, 'no_date'], [{ testDate: '2027-01-05' }, 'past'], [{ testDate: today }, 'today'],
    [{ testDate: '2027-03-01', weeklyHours: 0 }, 'no_hours'], [{ testDate: '2027-03-01', weeklyHours: undefined }, 'no_hours']] as [Partial<PlanInput>, string][])('%o is %s', (x, status) => expect(plan(x).status).toBe(status))
})

describe('weekly plan', () => {
  const p = plan({ testDate: '2027-03-04', lessons })
  it('covers every day once, in weeks from Monday, up to the day before the test', () => {
    expect(p.daysLeft).toBe(57); expect(p.weeks[0]).toMatchObject({ start: today, end: '2027-01-10' }); expect(p.weeks.at(-1)).toMatchObject({ start: '2027-03-01', end: '2027-03-03' })
    p.weeks.slice(1).forEach((w, i) => { expect(w.start).toBe(addDays(p.weeks[i]!.end, 1)); expect(w.start).toBe(monday(w.start)) })
  })
  it('scales part weeks and matches the weekly hours', () => {
    const q = plan({ testDate: '2027-03-04' })
    expect(q.weeks[0]!.minutes).toBe(300); expect(q.weeks[1]!.minutes).toBe(420)
    for (const x of [p, q]) expect(Math.abs(total(x) - 57 * 60)).toBeLessThanOrEqual(20)
  })
  it('puts lessons first, in order, with pages, then practice', () => {
    const list = kinds(p)
    expect(p.weeks.flatMap(w => w.items.flatMap(i => i.kind === 'lesson' ? [i.lessonId] : []))).toEqual(lessons.map(l => l.id))
    expect(list.lastIndexOf('lesson')).toBeLessThan(list.indexOf('practice')); expect(p.unplaced).toBe(0)
    expect(p.weeks[0]!.items[0]).toMatchObject({ kind: 'lesson', minutes: 20, pages: '99-113' })
  })
  it('keeps the last 14 days for up to three mocks and review', () => {
    const start = '2027-02-18'
    for (const w of p.weeks) {
      if (w.start >= start) expect(w.items.every(i => i.kind === 'mock' || i.kind === 'review')).toBe(true)
      if (w.end < start) expect(w.items.some(i => i.kind === 'mock' || i.kind === 'review')).toBe(false)
    }
    expect(p.mocks).toBe(3); expect(kinds(p).filter(k => k === 'mock')).toHaveLength(3)
    expect(plan({ testDate: '2027-03-04', weeklyHours: 40 }).mocks).toBe(3); expect(plan({ testDate: '2027-03-04', weeklyHours: 1 }).mocks).toBe(0)
  })
  it('shares practice by priority over time', () => {
    const long = plan({ testDate: '2027-08-01', weeklyHours: 10 }), minutes = new Map<string, number>()
    for (const i of long.weeks.flatMap(w => w.items)) if (i.kind === 'practice') minutes.set(i.task, (minutes.get(i.task) ?? 0) + i.minutes)
    const all = [...minutes.values()].reduce((a, b) => a + b, 0), sum = tasks.reduce((n, t) => n + t.priority, 0)
    for (const t of tasks) expect(Math.abs(minutes.get(t.task)! / all - t.priority / sum)).toBeLessThan(0.02)
  })
  it('has only mocks and review under two weeks', () => {
    const x = plan({ testDate: '2027-01-16', lessons })
    expect(x.short).toBe(true); expect(new Set(kinds(x))).toEqual(new Set(['mock', 'review'])); expect(x.unplaced).toBe(16)
  })
  it('stops after 40 weeks', () => {
    const x = plan({ testDate: '2029-01-01' })
    expect(x.weeks).toHaveLength(40); expect(x.truncated).toBe(true); expect(kinds(x)).not.toContain('mock')
  })
  it('counts lessons that do not fit when hours are few, and still places some', () => {
    const x = plan({ testDate: '2027-02-10', weeklyHours: 0.5, lessons })
    expect(kinds(x)).toContain('lesson'); expect(x.unplaced).toBeGreaterThan(0)
  })
  it('has no empty or negative times in any case', () => {
    for (let d = 1; d < 120; d += 3) for (const weeklyHours of [0.5, 2, 5, 13, 60]) {
      const x = plan({ testDate: addDays(today, d), weeklyHours, lessons })
      expect(x.weeks.flatMap(w => w.items).every(i => i.minutes > 0)).toBe(true)
      expect(Math.abs(total(x) - d * weeklyHours * 60 / 7)).toBeLessThanOrEqual(25)
    }
  })
})

it('collects guidebook pages only', () => expect(guidebookPages({ sources: [{ id: 'CG', title: '', page: 'pp. 99-113' }, { id: 'WEB', title: '', url: '' }, { id: 'CG', title: '', page: '120' }] })).toBe('99-113, 120'))
