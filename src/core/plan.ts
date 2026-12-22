import { type TaskPriority } from './mastery'
import { addDays, dayNumber, daysBetween } from './dates'
import type { Lesson } from './types'

export const FINAL_DAYS = 14, MAX_WEEKS = 40
const MOCK = 180, MAX_MOCKS = 3

export type PlanItem =
  | { kind: 'lesson'; lessonId: string; title: string; minutes: number; pages?: string }
  | { kind: 'practice'; task: string; name: string; minutes: number }
  | { kind: 'mock'; minutes: number }
  | { kind: 'review'; minutes: number }
export interface PlanWeek { start: string; end: string; minutes: number; items: PlanItem[] }
export type Plan =
  | { status: 'no_date' | 'past' | 'today' }
  | { status: 'no_hours'; daysLeft: number }
  | {
    status: 'ok'; daysLeft: number; weeks: PlanWeek[]
    /** The test is further away than the plan covers */
    truncated: boolean
    /** Unread lessons that do not fit before the last two weeks */
    unplaced: number
    /** There are 14 days or fewer, so the plan is only review and mocks */
    short: boolean
    mocks: number
  }

/** A real calendar date in YYYY-MM-DD */
export const isDate = (s: string | undefined): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(dayNumber(s)) && addDays(s, 0) === s
/** Monday of the week holding this day */
export const monday = (day: string) => addDays(day, -((dayNumber(day) + 3) % 7))

/** Shares minutes in proportion to the weights, in steps of 5 that add up to the total rounded to 5. */
function share(minutes: number, weights: number[]): number[] {
  const units = Math.max(0, Math.round(minutes / 5)), sum = weights.reduce((a, b) => a + b, 0)
  if (!sum) return weights.map(() => 0)
  let run = 0, given = 0
  return weights.map(w => { run += w; const upTo = Math.round(units * run / sum), n = upTo - given; given = upTo; return n * 5 })
}

/** Printed guidebook pages for a lesson, without repeats */
export const guidebookPages = (l: Pick<Lesson, 'sources'>) => [...new Set(l.sources.flatMap(s => s.id === 'CG' && s.page ? [s.page.replace(/^pp?\.\s*/i, '')] : []))].join(', ') || undefined

export interface PlanInput { today: string; testDate?: string; weeklyHours?: number; /** Unread, in priority order */ lessons: Lesson[]; tasks: TaskPriority[] }
/** A week by week plan up to the day before the test. Weeks start on Monday, and part weeks get a share of the weekly hours. */
export function buildPlan({ today, testDate, weeklyHours, lessons, tasks }: PlanInput): Plan {
  if (!isDate(testDate)) return { status: 'no_date' }
  const daysLeft = daysBetween(today, testDate)
  if (daysLeft < 0) return { status: 'past' }
  if (!daysLeft) return { status: 'today' }
  if (!weeklyHours || weeklyHours <= 0) return { status: 'no_hours', daysLeft }
  const perDay = weeklyHours * 60 / 7, finalStart = addDays(testDate, -FINAL_DAYS)

  // Split each week at the start of the last 14 days.
  const spans: { start: string; end: string; study: number; final: number }[] = []
  let start = today
  while (start < testDate && spans.length < MAX_WEEKS) {
    const next = addDays(monday(start), 7), stop = next < testDate ? next : testDate
    const final = Math.max(0, Math.min(daysBetween(start, stop), daysBetween(finalStart, stop)))
    spans.push({ start, end: addDays(stop, -1), study: (daysBetween(start, stop) - final) * perDay, final: final * perDay })
    start = stop
  }
  const truncated = start < testDate
  const weeks: PlanWeek[] = spans.map(s => ({ start: s.start, end: s.end, minutes: 0, items: [] }))

  // Lessons first. A lesson goes in when at least half of it fits, and the difference is carried to the next week.
  const queue = [...lessons], credit = tasks.map(() => 0), sum = tasks.reduce((n, t) => n + t.priority, 0)
  let budget = 0
  spans.forEach((s, i) => {
    if (!s.study) return
    budget += s.study
    while (queue.length && budget >= queue[0]!.minutes / 2) {
      const l = queue.shift()!, pages = guidebookPages(l)
      weeks[i]!.items.push({ kind: 'lesson', lessonId: l.id, title: l.title, minutes: l.minutes, ...(pages && { pages }) })
      budget -= l.minutes
    }
    if (queue.length || budget <= 0 || !sum) return
    // Then practice. Each week takes the few tasks furthest behind their share, so over time every task gets time in line with its priority.
    tasks.forEach((t, k) => { credit[k]! += budget * t.priority / sum })
    const top = tasks.map((_, k) => k).filter(k => credit[k]! > 0).sort((a, b) => credit[b]! - credit[a]!).slice(0, Math.min(4, Math.max(1, Math.floor(budget / 30))))
    share(budget, top.map(k => credit[k]!)).forEach((minutes, j) => {
      const k = top[j]!
      credit[k]! -= minutes
      if (minutes) weeks[i]!.items.push({ kind: 'practice', task: tasks[k]!.task, name: tasks[k]!.name, minutes })
    })
    budget = 0
  })

  // The last 14 days: mocks take up to three quarters of the time, and review takes the rest.
  const room = spans.map(s => s.final), total = room.reduce((a, b) => a + b, 0)
  const mocks = Math.min(MAX_MOCKS, Math.max(Math.floor(total * 0.75 / MOCK), total >= MOCK ? 1 : 0))
  for (let m = 0; m < mocks; m++) {
    const i = room.indexOf(Math.max(...room))
    room[i]! -= MOCK; weeks[i]!.items.push({ kind: 'mock', minutes: MOCK })
  }
  share(total - mocks * MOCK, room.map(r => Math.max(0, r))).forEach((minutes, i) => { if (minutes) weeks[i]!.items.push({ kind: 'review', minutes }) })
  weeks.forEach(w => { w.minutes = w.items.reduce((n, x) => n + x.minutes, 0) })
  return { status: 'ok', daysLeft, weeks, truncated, unplaced: queue.length, short: daysLeft <= FINAL_DAYS, mocks }
}
