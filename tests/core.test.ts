import { pageLabel } from '../src/renderer/view'
import { describe, expect, it } from 'vitest'
import { grade, isAnswered, parseNumber, place } from '../src/core/grade'
import { buildSession, eligible, reconcile } from '../src/core/session'
import { applyOverride, editError, editOf } from '../src/core/edits'
import { pickDiagnostic, quotas } from '../src/core/diagnostic'
import type { ExamConfig, Question } from '../src/core/types'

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
  it('keeps unverified, retired and mock questions out of practice', () => expect(eligible(bank).map(x => x.id)).toEqual(['a', 'v2', 'v1', 'v3']))
  it('filters a vignette by its own type', () => expect(eligible(bank, { types: ['multiple_choice'] }).map(x => x.id)).toEqual(['a']))
  it('keeps a vignette together and in order', () => {
    for (let i = 0; i < 30; i++) expect(buildSession(bank, 'practice', { count: 10 }).items.map(x => x.questionId).join()).toContain('v1,v2,v3')
  })
})

describe('page labels', () => {
  it('adds p. or pp. only to numbers', () =>
    expect(['34', '34-36', 'xxiii', 'p. 34', 'section 3.5', 'Glossary G.11'].map(pageLabel)).toEqual(['p. 34', 'pp. 34-36', 'p. xxiii', 'p. 34', 'section 3.5', 'Glossary G.11']))
})

describe('diagnostic', () => {
  const exam = { areas: [['EC', 14], ['PD', 15], ['PR', 16], ['SP', 19], ['FF', 16], ['SC', 20]].map(([id, weight]) => ({ id, name: '', weight, tasks: [{ id: `${id}.1`, name: '' }, { id: `${id}.2`, name: '' }] })) } as unknown as ExamConfig
  const bank = exam.areas.flatMap(a => Array.from({ length: 12 }, (_, i) => q({ id: `${a.id}-${i}`, area: a.id, task: `${a.id}.${i < 9 ? 1 : 2}`, ...(i === 0 && { vignetteId: 'V' }), ...(i === 1 && { pool: 'mock' }), ...(i === 2 && { status: 'needs_review' }) })))
  it('splits 30 by exam weight', () => expect(quotas(exam.areas.map(a => a.weight), 30)).toEqual([4, 4, 5, 6, 5, 6]))
  it('covers every task with verified single practice questions, unseen first', () => {
    const attempts = [{ questionId: 'EC-3' }] as never
    for (let i = 0; i < 20; i++) {
      const got = pickDiagnostic(exam, bank, { attempts })
      expect(got).toHaveLength(30); expect(new Set(got).size).toBe(30)
      expect(got.some(x => x.vignetteId || x.pool === 'mock' || x.status !== 'verified' || x.id === 'EC-3')).toBe(false)
      expect(exam.areas.every(a => a.tasks.every(t => got.some(x => x.task === t.id)))).toBe(true)
    }
  })
})

describe('reports and edits', () => {
  const x = q({ revision: 2, stem: 'old', explanation: 'why', options: ['a', 'b'].map(id => ({ id, text: id, rationale: id })), answer: { optionId: 'a' } })
  const edit = { ...editOf(x), stem: 'new', optionId: 'b' }
  it('keeps a reported question out of sessions until cleared', () => {
    const r = applyOverride(x, { report: { kind: 'answer', note: '', at: '' } })
    expect(eligible([r])).toEqual([]); expect(eligible([applyOverride(x)])).toHaveLength(1)
  })
  it('uses an edit only once it was checked, and gives it its own revision', () => {
    expect(applyOverride(x, { edit: { base: 2, n: 1, data: edit } })).toMatchObject({ status: 'needs_review', stem: 'new' })
    const ok = applyOverride(x, { edit: { base: 2, n: 3, data: { ...edit, checked: true } } })
    expect(ok).toMatchObject({ status: 'verified', edited: true, revision: 2003, answer: { optionId: 'b' } }); expect(grade(ok, { optionId: 'b' })).toBe(true)
  })
  it('ignores an edit of an older version', () => expect(applyOverride(x, { edit: { base: 1, n: 1, data: edit } })).toEqual(x))
  it('refuses an edit that cannot be answered', () => {
    expect(editError(x, edit)).toBeNull(); expect(editError(x, { ...edit, optionId: 'z' })).toBeTruthy(); expect(editError(x, { ...edit, stem: ' ' })).toBeTruthy()
    expect(editError(x, { ...edit, options: edit.options!.map(o => ({ ...o, text: 'same' })) })).toBeTruthy()
    expect(editError(q({ type: 'fill_blank', answer: { value: 4 } }), { stem: 's', explanation: 'e', value: NaN, checked: true })).toBeTruthy()
  })
})
