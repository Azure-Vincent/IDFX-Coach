import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import type { PracticeSession, Question } from '../src/core/types'
import { Store } from '../src/main/db'

let dir: string, store: Store
const file = () => join(dir, 'p.db')
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'idfx-')); store = new Store(file()) })
afterEach(() => { store.close(); rmSync(dir, { recursive: true }) })
const question = { id: 'PR-0001', revision: 1, area: 'PR', type: 'multiple_choice', answer: { optionId: 'a' } } as Question
const session = (over: Partial<PracticeSession> = {}): PracticeSession => ({ id: 's1', mode: 'practice', startedAt: '', index: 0, items: [{ questionId: 'PR-0001', revision: 1, response: { optionId: 'a' }, confidence: 'certain', seconds: 4 }], ...over })

it('keeps an open session, answers and settings after a restart', () => {
  store.saveSession(session()); store.submit(session(), question); store.saveSettings({ theme: 'dark', textScale: 1.4 })
  store.close(); store = new Store(file())
  expect(store.session()?.items[0]).toMatchObject({ correct: true, response: { optionId: 'a' } })
  expect(store.progress()).toMatchObject({ total: 1, correct: 1, areas: [{ area: 'PR', answered: 1, correct: 1 }] })
  expect(store.settings()).toEqual({ theme: 'dark', textScale: 1.4 })
})
it('records a repeated submit once', () => { store.submit(session(), question); store.submit(session(), question); expect(store.progress().total).toBe(1) })
it('keeps samples out of the totals', () => expect(store.submit(session({ mode: 'samples' }), question)).toMatchObject({ total: 0, sampleTotal: 1, areas: [] }))
it('refuses an answer without a confidence level', () => {
  const s = session(); delete s.items[0]!.confidence
  expect(() => store.submit(s, question)).toThrow(); expect(store.progress().total).toBe(0)
})
it('limits text size to the supported range', () => { store.saveSettings({ theme: 'light', textScale: 99 }); expect(store.settings().textScale).toBe(1.6) })
