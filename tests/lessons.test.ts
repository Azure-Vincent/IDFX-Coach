import { describe, expect, it } from 'vitest'
import { checkQuestions, checkResult, dueLessons, guidebookPages, laterQuestions, learning, lessonGroups, openCheck, readState } from '../src/core/lessons'
import { eligible } from '../src/core/session'
import type { Attempt, ExamConfig, GuidedLesson, Lesson, PracticeSession, Question } from '../src/core/types'

const lesson = (x: Partial<Lesson> = {}) => ({ id: 'L-PR.1', revision: 2, area: 'PR', task: 'PR.1', status: 'verified', checkQuestionIds: ['a', 'b', 'c'], ...x }) as Lesson
const at = (questionId: string, correct: boolean, mode: Attempt['mode'] = 'lesson') => ({ questionId, correct, mode }) as Attempt
const q = (id: string, x: Partial<Question> = {}) => ({ id, pool: 'lesson_check', status: 'verified', ...x }) as Question

it('groups lessons in blueprint order without retired ones', () => {
  const exam = { areas: [{ id: 'SP', tasks: [{ id: 'SP.1' }] }, { id: 'PR', tasks: [{ id: 'PR.1' }, { id: 'PR.2' }, { id: 'PR.3' }] }] } as unknown as ExamConfig
  const g = lessonGroups([lesson({ id: 'z', task: 'PR.2' }), lesson(), lesson({ id: 'old', task: 'PR.3', status: 'retired' })], exam)
  expect(g.map(x => [x.area.id, x.lessons.map(l => l.id)])).toEqual([['SP', []], ['PR', ['L-PR.1', 'z']]])
})
it('knows unread, read and updated', () => {
  expect(readState(lesson())).toBe('unread')
  expect(readState(lesson(), { lessonId: '', revision: 2 })).toBe('unread')
  expect(readState(lesson(), { lessonId: '', revision: 2, readAt: 'x' })).toBe('read')
  expect(readState(lesson(), { lessonId: '', revision: 1, readAt: 'x' })).toBe('updated')
})
describe('check result', () => {
  it('uses the latest lesson answer to each question', () => {
    expect(checkResult(lesson(), [at('a', false), at('b', true), at('a', true), at('c', true)])).toEqual({ answered: 3, right: 3, total: 3, passed: true })
    expect(checkResult(lesson(), [at('a', true), at('b', true), at('c', true), at('b', false)])).toMatchObject({ right: 2, passed: false })
  })
  it('ignores other modes and other questions, and counts unanswered ones', () => {
    expect(checkResult(lesson(), [at('a', true), at('b', true, 'practice'), at('gone', true)])).toEqual({ answered: 1, right: 1, total: 3, passed: false })
  })
})
it('offers a check only when all its questions are verified lesson checks', () => {
  expect(checkQuestions(lesson(), [q('c'), q('a'), q('b')])!.map(x => x.id)).toEqual(['a', 'b', 'c'])
  expect(checkQuestions(lesson(), [q('a'), q('b'), q('c', { status: 'needs_review' })])).toBeNull()
  expect(checkQuestions(lesson(), [q('a'), q('b'), q('c', { pool: 'mock' })])).toBeNull()
  expect(checkQuestions(lesson(), [q('a'), q('b')])).toBeNull()
})
it('finds an unfinished check for this lesson only', () => {
  const s = { lessonId: 'L-PR.1', index: 2, items: [{}, {}, {}] } as unknown as PracticeSession
  expect(openCheck(lesson(), s)).toBe(s)
  expect(openCheck(lesson(), { ...s, index: 3 })).toBeUndefined()
  expect(openCheck(lesson({ id: 'L-PR.2' }), s)).toBeUndefined()
  expect(openCheck(lesson())).toBeUndefined()
})
it('reads printed pages', () => {
  expect(guidebookPages('99-113, 120')).toEqual([{ label: '99-113', first: 99 }, { label: '120', first: 120 }])
  expect(guidebookPages('pp. 7\u20139')).toEqual([{ label: '7-9', first: 7 }])
  expect(guidebookPages(undefined)).toEqual([])
})

describe('learning a guided lesson', () => {
  const l = { ...lesson(), bigIdea: '', laterCheckIds: ['x', 'y', 'z'] } as unknown as GuidedLesson
  const on = (day: string, ids: string, correct = true, mode: Attempt['mode'] = 'lesson') => [...ids].map(id => ({ questionId: id, correct, mode, day }) as Attempt)
  const quick = on('2027-01-01', 'abc')
  it('opens the later check the day after the quick check is passed', () => {
    expect(learning(l, on('2027-01-01', 'ab'), '2027-01-05')).toEqual({ stage: 'new' })
    expect(learning(l, quick, '2027-01-01')).toEqual({ stage: 'waiting', from: '2027-01-02' })
    expect(learning(l, quick, '2027-01-02')).toMatchObject({ stage: 'due' })
  })
  it('counts it as learned only after all three later answers are right on another day', () => {
    expect(learning(l, [...quick, ...on('2027-01-01', 'xyz')], '2027-01-01').stage).toBe('waiting')
    expect(learning(l, [...quick, ...on('2027-01-02', 'xyz', true, 'practice')], '2027-01-02').stage).toBe('due')
    expect(learning(l, [...quick, ...on('2027-01-02', 'xyz')], '2027-01-02').stage).toBe('learned')
  })
  it('moves the next try to another day after a miss, and asks for all three again', () => {
    const miss = [...quick, ...on('2027-01-02', 'x', false), ...on('2027-01-02', 'yz')]
    expect(learning(l, [...miss, ...on('2027-01-02', 'x')], '2027-01-02')).toEqual({ stage: 'waiting', from: '2027-01-03' })
    expect(learning(l, [...miss, ...on('2027-01-03', 'x')], '2027-01-03').stage).not.toBe('learned')
    expect(learning(l, [...miss, ...on('2027-01-03', 'xyz')], '2027-01-03').stage).toBe('learned')
  })
  it('keeps the later questions out of practice, and offers them only when verified', () => {
    const later = ['x', 'y', 'z'].map(id => q(id, { pool: 'later_check' }))
    expect(eligible(later)).toEqual([])
    expect(laterQuestions(l, later)).toHaveLength(3)
    expect(laterQuestions(l, [...later.slice(1), q('x', { pool: 'later_check', status: 'needs_review' })])).toBeNull()
    expect(dueLessons([l], later, quick, '2027-01-02')).toHaveLength(1); expect(dueLessons([{ ...l, status: 'needs_review' }], later, quick, '2027-01-02')).toHaveLength(0)
  })
})
