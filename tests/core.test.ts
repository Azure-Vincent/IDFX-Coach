import { pageLabel } from '../src/renderer/view'
import { describe, expect, it } from 'vitest'
import { grade, isAnswered, parseNumber, place } from '../src/core/grade'
import { buildSession, eligible, reconcile } from '../src/core/session'
import type { Question } from '../src/core/types'

const q = (x: Partial<Question>): Question => ({ id: 'PR-1', revision: 1, area: 'PR', task: 'PR.1', type: 'multiple_choice', difficulty: 1, skill: 'apply', pool: 'practice', stem: '', answer: {}, explanation: '', usesCodeValue: false, sources: [], status: 'verified', ...x })

describe('numbers', () => {
  it.each([['1,250', 1250], ['1250.50', 1250.5], ['.5', 0.5], [' 7 ', 7], ['-3', -3], ['1,234,567', 1234567]])('reads %s', (t, n) => expect(parseNumber(t)).toBe(n))
  it.each(['', '.', '-', '12 ft', '1,25', '1e3', '1.2.3', '12,', undefined])('rejects %s', t => expect(parseNumber(t)).toBeNull())
})

describe('grading', () => {
  it('accepts a number inside the tolerance and rejects one outside', () => {
    const x = q({ type: 'fill_blank', answer: { value: 0.3, tolerance: 0.1 } })
    expect(grade(x, { text: '0.4' })).toBe(true); expect(grade(x, { text: '0.2' })).toBe(true); expect(grade(x, { text: '0.41' })).toBe(false); expect(grade(x, { text: '' })).toBe(false)
  })
  it('needs every placement right', () => {
    const x = q({ type: 'drag_place', answer: { placements: { a: '1', b: '2' } } })
    expect(grade(x, { placements: { a: '1', b: '2' } })).toBe(true); expect(grade(x, { placements: { a: '1', b: '3' } })).toBe(false)
    expect(isAnswered(x, { placements: { a: '1' } })).toBe(false)
  })
  it('grades single choices', () => {
    expect(grade(q({ answer: { optionId: 'b' } }), { optionId: 'b' })).toBe(true)
    expect(grade(q({ type: 'hot_spot', answer: { targetId: 'C' } }), { targetId: 'A' })).toBe(false)
  })
  it('moves, swaps out and returns tokens', () => {
    expect(place({ a: '1' }, 'a', '2')).toEqual({ a: '2' }); expect(place({ a: '1' }, 'b', '1')).toEqual({ b: '1' }); expect(place({ a: '1' }, 'a', null)).toEqual({})
  })
})

describe('saved sessions after a content update', () => {
  const old = q({ id: 'a', options: [{ id: 'a', text: '', rationale: '' }, { id: 'b', text: '', rationale: '' }] })
  const now = { ...old, revision: 2, options: [{ id: 'c', text: '', rationale: '' }, { id: 'd', text: '', rationale: '' }] }
  const saved = buildSession([old], 'practice', {}); saved.items[0]!.response = { optionId: 'b' }
  it('asks a changed question afresh', () => {
    const i = reconcile(saved, new Map([['a', now]]))!.items[0]!
    expect(i.response).toEqual({}); expect([...i.optionOrder!].sort()).toEqual(['c', 'd'])
  })
  it('leaves an unchanged one alone and drops a session with a missing one', () => {
    expect(reconcile(saved, new Map([['a', old]]))).toEqual(saved); expect(reconcile(saved, new Map())).toBeNull()
  })
  it('keeps the result of an answered one', () => expect(reconcile({ ...saved, items: [{ ...saved.items[0]!, correct: true }] }, new Map([['a', now]]))!.items[0]!.correct).toBe(true))
})

describe('sessions', () => {
  const bank = [q({ id: 'a' }), q({ id: 'b', status: 'needs_review' }), q({ id: 'c', pool: 'mock' }), q({ id: 'd', status: 'retired' }), q({ id: 'v2', vignetteId: 'VG-001' }), q({ id: 'v1', vignetteId: 'VG-001', area: 'SP' }), q({ id: 'v3', vignetteId: 'VG-001' })]
  it('keeps unverified, retired and mock questions out of practice', () => expect(eligible(bank, 'practice').map(x => x.id)).toEqual(['a', 'v2', 'v1', 'v3']))
  it('never offers mock or retired questions as samples', () => expect(eligible(bank, 'samples').map(x => x.id)).not.toEqual(expect.arrayContaining(['c'])))
  it('filters a vignette by its own type', () => expect(eligible(bank, 'practice', { types: ['multiple_choice'] }).map(x => x.id)).toEqual(['a']))
  it('keeps a vignette together and in order', () => {
    for (let i = 0; i < 30; i++) expect(buildSession(bank, 'practice', { count: 10 }).items.map(x => x.questionId).join()).toContain('v1,v2,v3')
  })
})

describe('page labels', () => {
  it('adds p. or pp. only to numbers', () =>
    expect(['34', '34-36', 'xxiii', 'p. 34', 'section 3.5', 'Glossary G.11'].map(pageLabel)).toEqual(['p. 34', 'pp. 34-36', 'p. xxiii', 'p. 34', 'section 3.5', 'Glossary G.11']))
})
