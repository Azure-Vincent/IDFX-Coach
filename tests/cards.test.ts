// A zone with daylight saving, set before any date is made. Clocks go forward 14 March 2027.
process.env.TZ = 'America/New_York'
import { describe, expect, it } from 'vitest'
import { counts, nextDue, previews, queue, review, showDay } from '../src/core/cards'
import { addDays, daysBetween, localDay } from '../src/core/dates'
import type { AreaId, CardState, Flashcard, History, Rating } from '../src/core/types'

const card = (id: string, area: AreaId = 'EC', x: Partial<Flashcard> = {}): Flashcard => ({ id, revision: 1, area, task: `${area}.1`, front: id, back: id, sources: [], status: 'verified', ...x })
const none = (): History => ({ attempts: [], causes: {}, cards: {}, cardReviews: [], lessons: {}, confused: {}, mocks: [], drills: [] })
const at = (day: string, time = '10:00') => new Date(`${day}T${time}:00`)
function rate(h: History, id: string, rating: Rating, now: Date): History {
  return { ...h, cards: { ...h.cards, [id]: review(h.cards[id], id, rating, now) }, cardReviews: [...h.cardReviews, { cardId: id, rating, at: now.toISOString(), day: localDay(now) }] }
}
const minutes = (s: CardState, now: Date) => (Date.parse(s.due) - now.getTime()) / 60_000
const dueDay = (s: CardState) => localDay(new Date(s.due))
const D = '2026-12-22'

describe('dates', () => {
  it('counts local days across clock changes', () => {
    expect(new Date(2027, 2, 14).getTimezoneOffset()).not.toBe(new Date(2027, 2, 15).getTimezoneOffset())
    expect(addDays('2027-03-13', 2)).toBe('2027-03-15'); expect(daysBetween('2027-03-13', '2027-03-15')).toBe(2); expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })
  it('names near days and dates the rest', () => {
    expect([showDay(D, D), showDay('2026-12-23', D), showDay('2026-12-21', D)]).toEqual(['today', 'tomorrow', 'yesterday'])
    expect(showDay('2026-12-28', D, 'en-US')).toBe('Mon, December 28'); expect(showDay('2027-01-02', D, 'en-US')).toContain('2027')
  })
})

describe('review', () => {
  const now = at(D)
  it('steps new cards through minutes, then days', () => {
    const again = review(undefined, 'a', 'again', now), good = review(undefined, 'a', 'good', now)
    expect(minutes(again, now)).toBe(1); expect(minutes(good, now)).toBe(10)
    const later = at(D, '10:10'), grown = review(good, 'a', 'good', later)
    expect(dueDay(grown) > D).toBe(true); expect(grown.reviews).toBe(2); expect(new Date(grown.due).getHours()).toBe(0)
  })
  it('relearns a forgotten card in the same sitting and counts the lapse', () => {
    const known = review(undefined, 'a', 'easy', now), then = at(dueDay(known)), lost = review(known, 'a', 'again', then)
    expect(minutes(lost, then)).toBe(10); expect(lost.lapses).toBe(1)
  })
  it('is deterministic and gives longer gaps to better ratings', () => {
    const s = review(undefined, 'a', 'easy', now), then = at(dueDay(s)), [h, g, e] = (['hard', 'good', 'easy'] as const).map(r => dueDay(review(s, 'a', r, then)))
    expect(h! < g! && g! < e!).toBe(true); expect(review(s, 'a', 'good', then)).toEqual(review(s, 'a', 'good', then))
  })
  it('counts the gap in local days, whatever the hour', () => {
    // 21:00 in New York is already the next day in UTC.
    const s = review(undefined, 'a', 'easy', at(D)), late = review(undefined, 'a', 'easy', at(D, '21:00')), then = at(dueDay(s), '08:00')
    expect(dueDay(late)).toBe(dueDay(s)); expect(dueDay(review(late, 'a', 'good', then))).toBe(dueDay(review(s, 'a', 'good', then)))
  })
  it('schedules nothing past a test date ahead, but at least a day away', () => {
    const s = review(undefined, 'a', 'easy', now)
    expect(dueDay(review(undefined, 'a', 'easy', now, '2026-12-25'))).toBe('2026-12-25')
    expect(dueDay(review(undefined, 'a', 'easy', now, '2026-12-23'))).toBe('2026-12-23')
    for (const past of [D, '2026-12-01']) expect(review(undefined, 'a', 'easy', now, past).due).toBe(s.due)
    expect(minutes(review(undefined, 'a', 'good', now, '2026-12-23'), now)).toBe(10)
  })
  it('survives a clock that was set back', () => {
    const s = review(undefined, 'a', 'good', now), back = at('2026-12-20')
    expect(dueDay(review(s, 'a', 'good', back)) > '2026-12-20').toBe(true)
  })
  it('previews what a rating will do', () => {
    expect(previews(undefined, 'a', now)).toMatchObject({ again: '1 min', hard: '6 min', good: '10 min' })
    expect(previews(undefined, 'a', now, '2026-12-23').easy).toBe('1 day'); expect(previews(undefined, 'a', at(D, '23:55')).good).toBe('10 min')
    expect(previews(undefined, 'a', at(D, '23:55'), '2026-12-23').easy).toBe('1 day')
  })
})

describe('queue', () => {
  const now = at(D), ids = (l: Flashcard[]) => l.map(c => c.id)
  const known = (h: History, id: string, due: string): History => ({ ...h, cards: { ...h.cards, [id]: { ...review(undefined, id, 'easy', at('2026-11-01')), due: at(due, '00:00').toISOString() } }, cardReviews: [...h.cardReviews, { cardId: id, rating: 'easy', at: '', day: '2026-11-01' }] })

  it('puts due cards first, most overdue first, then new ones', () => {
    const cards = ['new', 'today', 'old', 'later'].map(id => card(id))
    const h = known(known(known(none(), 'today', D), 'old', '2026-12-01'), 'later', '2026-12-23')
    expect(ids(queue(cards, h, now))).toEqual(['old', 'today', 'new']); expect(counts(cards, h, now)).toEqual({ due: 2, new: 1, learning: 0 })
    expect(ids(queue(cards, h, at(D, '00:00')))).toContain('today')
  })
  it('mixes new cards across areas', () => {
    const cards = [card('e1'), card('e2'), card('e3'), card('p1', 'PD'), card('p2', 'PD'), card('s1', 'SP')]
    expect(ids(queue(cards, none(), now))).toEqual(['e1', 'p1', 's1', 'e2', 'p2', 'e3'])
    expect(ids(queue(cards, none(), now, 10, 'PD'))).toEqual(['p1', 'p2'])
    // Same order when the queue is read again after each card
    expect(ids(queue(cards, rate(none(), 'e1', 'easy', now), now))).toEqual(['p1', 's1', 'e2', 'p2', 'e3'])
  })
  it('limits new cards per local day across all areas', () => {
    const cards = Array.from({ length: 15 }, (_, i) => card(`c${String(i).padStart(2, '0')}`, i % 2 ? 'PD' : 'EC'))
    let h = none()
    for (const c of queue(cards, h, now).slice(0, 4)) h = rate(rate(h, c.id, 'again', now), c.id, 'easy', now)
    expect(counts(cards, h, now).new).toBe(6); expect(counts(cards, h, now, 10, 'PD').new).toBe(5); expect(counts(cards, h, at('2026-12-23')).new).toBe(10)
    expect(counts(cards, h, now, 3).new).toBe(0)
  })
  it('brings learning cards back in the same sitting', () => {
    const cards = [card('a'), card('b')]
    const h = rate(none(), 'a', 'again', now)
    expect(ids(queue(cards, h, now))).toEqual(['b', 'a']); expect(ids(queue(cards, h, at(D, '10:02')))).toEqual(['a', 'b']); expect(counts(cards, h, now).learning).toBe(1)
  })
  it('can be worked to the end', () => {
    const cards = Array.from({ length: 12 }, (_, i) => card(`c${i}`))
    let h = none(), n = 0
    for (let q = queue(cards, h, now); q.length && n < 100; q = queue(cards, h, now), n++) h = rate(h, q[0]!.id, n % 5 ? 'good' : 'again', now)
    expect(n).toBeLessThan(100); expect(Object.keys(h.cards)).toHaveLength(10)
    expect(nextDue(cards, h, now)).toMatchObject({ day: '2026-12-23', new: 2 })
  })
  it('ignores unverified cards and history for cards that are gone', () => {
    const cards = [card('a', 'EC', { status: 'needs_review' }), card('b')]
    const h = rate(rate(none(), 'gone', 'again', now), 'a', 'again', now)
    expect(ids(queue(cards, h, now, 1))).toEqual(['b'])
  })
  it('says when the next cards are due', () => {
    const cards = [card('a'), card('b'), card('c')]
    const h = known(known(known(none(), 'a', '2026-12-30'), 'b', '2026-12-26'), 'c', '2026-12-26')
    expect(nextDue(cards, h, now)).toEqual({ day: '2026-12-26', due: 2, new: 0 }); expect(nextDue([], h, now)).toBeNull()
  })
})

describe('a test date set after cards were rated', () => {
  const card = [{ id: 'a', area: 'EC', status: 'verified' }] as unknown as Flashcard[]
  const day = (d: string) => new Date(`${d}T12:00:00`)
  const h = { ...none(), cards: { a: review(undefined, 'a', 'easy', day('2026-12-01')) } }
  it('brings a later card forward to the test date, once', () => {
    expect(nextDue(card, h, day('2026-12-01'))!.day > '2026-12-05').toBe(true)
    expect(nextDue(card, h, day('2026-12-01'), 10, undefined, '2026-12-05')!.day).toBe('2026-12-05')
    expect(queue(card, h, day('2026-12-05'), 10, undefined, '2026-12-05')).toHaveLength(1)
    const after = { ...h, cards: { a: review(h.cards.a, 'a', 'good', day('2026-12-05'), '2026-12-05') } }
    expect(queue(card, after, day('2026-12-05'), 10, undefined, '2026-12-05')).toHaveLength(0)
  })
})
