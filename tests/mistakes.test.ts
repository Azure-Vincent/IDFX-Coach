import { describe, expect, it } from 'vitest'
import { clearedMistakes, openMistakes, retest } from '../src/core/mistakes'
import type { Attempt, Confidence, History, Question } from '../src/core/types'

const q = (id: string, x: Partial<Question> = {}): Question => ({ id, revision: 1, area: 'PR', task: 'PR.1', type: 'multiple_choice', difficulty: 1, skill: 'apply', pool: 'practice', stem: id, answer: {}, explanation: '', usesCodeValue: false, sources: [], status: 'verified', ...x })
const a = (questionId: string, day: string, correct: boolean, confidence: Confidence = 'fairly'): Attempt => ({ questionId, area: 'PR', mode: 'practice', correct, confidence, seconds: 5, at: `${day}T12:00:00Z`, day })
const h = (attempts: Attempt[], causes: History['causes'] = {}): History => ({ attempts, causes, cards: {}, cardReviews: [], lessons: {}, confused: {}, mocks: [], drills: [] })
const [D1, D2, D3, D4, D5] = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01'] as const

describe('mistakes log', () => {
  it('starts with a wrong answer and is due from the next day', () => {
    const log = h([a('x', D1, false, 'certain'), a('y', D1, true)], { x: 'lookup' })
    expect(openMistakes([q('x'), q('y')], log, D1)).toMatchObject([{ question: { id: 'x' }, wrongOn: D1, confident: true, cause: 'lookup', rightDays: 0, dueOn: D2, due: false }])
    expect(openMistakes([q('x')], log, D2)[0]!.due).toBe(true)
  })
  it('counts different days, not answers, and is not due again the same day', () => {
    const log = h([a('x', D1, false), a('x', D2, true), a('x', D2, true)])
    expect(openMistakes([q('x')], log, D2)[0]).toMatchObject({ rightDays: 1, due: false }); expect(openMistakes([q('x')], log, D3)[0]!.due).toBe(true)
  })
  it('does not count a right answer on the day of the miss', () =>
    expect(openMistakes([q('x')], h([a('x', D1, false), a('x', D1, true)]), D1)[0]).toMatchObject({ rightDays: 0, dueOn: D2 }))
  it('clears on the third day, across a new year', () => {
    const log = h([a('x', D1, false), a('x', D3, true), a('x', D4, true), a('x', D5, true)])
    expect(openMistakes([q('x')], log, D5)).toEqual([]); expect(clearedMistakes([q('x')], log, D5)).toMatchObject([{ wrongOn: D1, clearedOn: D5 }])
  })
  it('starts again after another wrong answer, even once cleared', () => {
    expect(openMistakes([q('x')], h([a('x', D1, false), a('x', D2, true), a('x', D3, true), a('x', D4, false)]), D4)[0]).toMatchObject({ rightDays: 0, wrongOn: D4 })
    const log = h([a('x', D1, false), a('x', D2, true), a('x', D3, true), a('x', D4, true), a('x', D5, false, 'certain')])
    expect(openMistakes([q('x')], log, D5)[0]).toMatchObject({ rightDays: 0, confident: true }); expect(clearedMistakes([q('x')], log, D5)).toEqual([])
  })
  it('judges confidence by the most recent wrong answer', () => expect(openMistakes([q('x')], h([a('x', D1, false, 'certain'), a('x', D2, false, 'guess')]), D3)[0]!.confident).toBe(false))
  it('keeps questions missed in a mock exam, and leaves out those that are gone or unverified', () => {
    const log = h(['gone', 'draft', 'mock'].map(id => a(id, D1, false)))
    expect(openMistakes([q('draft', { status: 'needs_review' }), q('mock', { pool: 'mock' })], log, D2).map(m => m.question.id)).toEqual(['mock'])
  })
  it('lists confident mistakes first, then the most recent', () => {
    const log = h([a('old', D1, false), a('sure', D1, false, 'certain'), a('new', D2, false)])
    expect(openMistakes(['old', 'sure', 'new'].map(id => q(id)), log, D3).map(m => m.question.id)).toEqual(['sure', 'new', 'old'])
  })
  it('re-tests due questions with a vignette kept together and in order', () => {
    const bank = [q('v1', { vignetteId: 'V' }), q('x'), q('v2', { vignetteId: 'V' }), q('v3', { vignetteId: 'V' })]
    const log = h([a('v2', D1, false, 'certain'), a('x', D1, false, 'certain'), a('v1', D1, false), a('v3', D3, false)])
    expect(retest(openMistakes(bank, log, D3)).map(x => x.id)).toEqual(['v1', 'v2', 'x'])
  })
})
