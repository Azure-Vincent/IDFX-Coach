import { describe, expect, it } from 'vitest'
import { checkQuestions, checkResult, guidebookPages, lessonGroups, openCheck, readState } from '../src/core/lessons'
import type { Attempt, ExamConfig, Lesson, PracticeSession, Question } from '../src/core/types'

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
