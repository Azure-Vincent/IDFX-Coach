import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { chapterOf, judge, lookupRound, median } from '../src/core/lookup'
import { topicProgress, topicSet } from '../src/core/topics'
import type { CodeBook, Drill, History, LookupTask, Question } from '../src/core/types'

const books: CodeBook[] = JSON.parse(readFileSync('content/code-outline.json', 'utf8'))
const task = (id: string, status: LookupTask['status'] = 'verified'): LookupTask => ({ id, revision: 1, prompt: '', book: 'IBC', section: '1004', why: '', words: [], near: [], sources: [], status })
const drill = (item: string, correct: boolean): Drill => ({ kind: 'lookup', item, correct, seconds: 5, at: '', day: '' })

describe('Code Lookup', () => {
  it('finds chapters and judges how far a pick was right', () => {
    expect(chapterOf(books, 'IBC', '1004')?.id).toBe('10'); expect(chapterOf(books, 'IRC', 'R311')?.id).toBe('3')
    expect(judge(books, task('a'), { book: 'IRC', chapter: '3', section: 'R311' })).toBe('wrong')
    expect(judge(books, task('a'), { book: 'IBC', chapter: '3', section: '304' })).toBe('book')
    expect(judge(books, task('a'), { book: 'IBC', chapter: '10', section: '1005' })).toBe('chapter')
    expect(judge(books, task('a'), { book: 'IBC', chapter: '10', section: '1004' })).toBe('right')
  })
  it('brings back missed tasks first, then new ones, and never unverified ones', () => {
    const tasks = [task('done'), task('new'), task('missed'), task('draft', 'needs_review')], drills = [drill('done', true), drill('missed', true), drill('missed', false)]
    expect(lookupRound(tasks, drills, 1).map(t => t.id)).toEqual(['missed'])
    expect(lookupRound(tasks, drills, 2).map(t => t.id).sort()).toEqual(['missed', 'new'])
    expect(lookupRound(tasks, drills).length).toBe(3)
  })
  it('takes the middle time', () => { expect(median([])).toBe(0); expect(median([9, 1, 5])).toBe(5); expect(median([1, 3, 5, 90])).toBe(4) })
})

describe('Plan Reading sets', () => {
  const q = (id: string, topic: Question['topic'], difficulty: 1 | 2 | 3 = 1) => ({ id, topic, difficulty, pool: 'practice', status: 'verified' }) as Question
  const all = [q('SP-1', 'read_plans'), q('SP-2', 'read_plans'), q('SP-3', 'read_plans', 3), q('SP-4', 'read_scales'), q('SP-5', 'wall_removal')]
  const history = (attempts: [string, boolean][]) => ({ attempts: attempts.map(([questionId, correct]) => ({ questionId, correct })) }) as unknown as History
  it('mixes topics evenly and leaves other topics out', () => {
    expect(topicSet(all, history([]), ['read_plans', 'read_scales'], 2).map(x => x.id)).toEqual(['SP-1', 'SP-4'])
    expect(topicSet(all, history([]), ['read_plans', 'read_scales'], 10).map(x => x.id)).toEqual(['SP-1', 'SP-2', 'SP-4', 'SP-3'])
  })
  it('puts new and missed questions first, and counts the last answer', () => {
    const h = history([['SP-1', true], ['SP-2', false]])
    expect(topicSet(all, h, ['read_plans'], 2).map(x => x.id)).toEqual(['SP-2', 'SP-3'])
    expect(topicProgress(all, h, 'read_plans')).toEqual({ total: 3, tried: 2, right: 1 })
  })
})
