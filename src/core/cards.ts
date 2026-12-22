import { addDays, daysBetween, localDay } from './dates'
import { createEmptyCard, fsrs, Rating as Grade, State, type Card } from 'ts-fsrs'
import type { AreaId, CardState, Flashcard, History, Rating } from './types'

export const RATINGS: Rating[] = ['again', 'hard', 'good', 'easy']
const GRADE = { again: Grade.Again, hard: Grade.Hard, good: Grade.Good, easy: Grade.Easy } as const
// New and forgotten cards step through 1 and 10 minutes, so they come back within the same sitting.
const scheduler = fsrs({ request_retention: 0.9, enable_fuzz: false, enable_short_term: true, learning_steps: ['1m', '10m'], relearning_steps: ['10m'] })

/** Local date as YYYY-MM-DD */
const parts = (day: string) => day.split('-').map(Number) as [number, number, number]
const midnight = (day: string) => { const [y, m, d] = parts(day); return new Date(y, m - 1, d) }
/** "today", "tomorrow", "yesterday", or a date in the learner's locale. Reads inside a sentence. */
export function showDay(day: string, today: string, locale?: string): string {
  const near = ({ '-1': 'yesterday', 0: 'today', 1: 'tomorrow' } as Record<string, string>)[daysBetween(today, day)]
  return near ?? midnight(day).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'long', ...(day.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) })
}

/** FSRS counts days in UTC. Giving it the local wall clock as if it were UTC makes it count the learner's days. */
const wall = (d: Date) => new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()))
const parse = (s: CardState) => JSON.parse(s.state) as Card
const isLearning = (s: CardState) => { const { state } = parse(s); return state === State.Learning || state === State.Relearning }

/**
 * The card after one rating. Steps of minutes are due at that minute; longer gaps are due from the start of a local day.
 * With a test date still ahead, nothing is scheduled past it, but always at least one day away.
 */
export function review(state: CardState | undefined, cardId: string, rating: Rating, now: Date, testDate?: string): CardState {
  const at = wall(now)
  const before = state ? parse(state) : createEmptyCard(at)
  // A clock set back must not give a negative gap.
  const seen = before.last_review ? Math.max(at.getTime(), new Date(before.last_review).getTime()) : at.getTime()
  const { card } = scheduler.next(before, new Date(seen), GRADE[rating])
  let due: Date
  if (card.state === State.Review) {
    const today = localDay(now), left = testDate ? daysBetween(today, testDate) : 0
    card.scheduled_days = Math.max(1, left > 0 ? Math.min(card.scheduled_days, left) : card.scheduled_days)
    due = midnight(addDays(today, card.scheduled_days))
  } else due = new Date(now.getTime() + card.due.getTime() - seen)
  return { cardId, due: due.toISOString(), state: JSON.stringify(card), reviews: card.reps, lapses: card.lapses }
}

const daysText = (days: number) => {
  const [n, unit] = days < 60 ? [days, 'day'] : days < 730 ? [Math.round(days / 30.4), 'month'] : [Math.round(days / 365), 'year']
  return `${n} ${unit}${n === 1 ? '' : 's'}`
}

/** When the card would come back after each rating: "10 min", "1 day", "3 months". */
export function previews(state: CardState | undefined, cardId: string, now: Date, testDate?: string): Record<Rating, string> {
  return Object.fromEntries(RATINGS.map(r => {
    const next = review(state, cardId, r, now, testDate), due = new Date(next.due)
    return [r, isLearning(next) ? `${Math.round((due.getTime() - now.getTime()) / 60_000)} min` : daysText(daysBetween(localDay(now), localDay(due)))]
  })) as Record<Rating, string>
}

/** The cards for now, by kind. `queue` puts them in order. */
function sort(cards: Flashcard[], history: History, now: Date, newPerDay: number, area?: AreaId, testDate?: string) {
  const ready = cards.filter(c => c.status === 'verified')
  const today = localDay(now)
  // A card rated before the test date was set can be due after it. It comes up by the test date instead, once.
  const dueAt = (c: Flashcard) => {
    const s = history.cards[c.id]!, at = Date.parse(s.due)
    if (!testDate || testDate < today || (testDate === today && String(parse(s).last_review).slice(0, 10) >= today)) return at
    return Math.min(at, midnight(testDate).getTime())
  }
  const seen = ready.filter(c => history.cards[c.id] && (!area || c.area === area)).sort((a, b) => dueAt(a) - dueAt(b))
  const learning = seen.filter(c => isLearning(history.cards[c.id]!))
  const isDue = (c: Flashcard) => dueAt(c) <= now.getTime()

  // New cards: the daily limit covers all areas, and the least introduced area goes first.
  const firstDay = new Map<string, string>()
  for (const r of history.cardReviews) if (!firstDay.has(r.cardId)) firstDay.set(r.cardId, r.day)
  const areas = [...new Set(ready.map(c => c.area))].map(id => {
    const mine = ready.filter(c => c.area === id)
    return { id, unseen: mine.filter(c => !history.cards[c.id]), today: mine.filter(c => firstDay.get(c.id) === today).length, total: mine.filter(c => history.cards[c.id]).length }
  })
  let room = Math.max(0, newPerDay - areas.reduce((n, a) => n + a.today, 0))
  const pool = areas.filter(a => !area || a.id === area), unseen = pool.reduce((n, a) => n + a.unseen.length, 0)
  const fresh: Flashcard[] = []
  while (room-- > 0) {
    const next = pool.filter(a => a.unseen.length).sort((a, b) => a.today - b.today || a.total - b.total)[0]
    if (!next) break
    fresh.push(next.unseen.shift()!); next.today++; next.total++
  }
  return { due: seen.filter(c => !isLearning(history.cards[c.id]!) && isDue(c)), later: seen.filter(c => !isLearning(history.cards[c.id]!) && !isDue(c)), steps: learning.filter(isDue), waiting: learning.filter(c => !isDue(c)), fresh, unseen, dueAt }
}

/**
 * What to study now: learning steps whose minutes are up, due cards (most overdue first), new cards mixed across areas,
 * then learning cards still waiting on their minutes, so a sitting never stalls on a timer.
 */
export function queue(cards: Flashcard[], history: History, now: Date, newPerDay = 10, area?: AreaId, testDate?: string): Flashcard[] {
  const s = sort(cards, history, now, newPerDay, area, testDate)
  return [...s.steps, ...s.due, ...s.fresh, ...s.waiting]
}

/** How many cards of each kind are in the queue now. */
export function counts(cards: Flashcard[], history: History, now: Date, newPerDay = 10, area?: AreaId, testDate?: string): { due: number; new: number; learning: number } {
  const s = sort(cards, history, now, newPerDay, area, testDate)
  return { due: s.due.length, new: s.fresh.length, learning: s.steps.length + s.waiting.length }
}

/** The next local day with cards once the queue is empty, and what it brings. Null when nothing is left to schedule. */
export function nextDue(cards: Flashcard[], history: History, now: Date, newPerDay = 10, area?: AreaId, testDate?: string): { day: string; due: number; new: number } | null {
  const s = sort(cards, history, now, newPerDay, area, testDate), tomorrow = addDays(localDay(now), 1)
  const days = s.later.map(c => localDay(new Date(s.dueAt(c))))
  const fresh = Math.min(newPerDay, s.unseen - s.fresh.length)
  const day = fresh > 0 ? tomorrow : days[0]
  return day ? { day, due: days.filter(d => d === day).length, new: Math.max(0, fresh) } : null
}
