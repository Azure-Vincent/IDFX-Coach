import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import type { MockExam, PracticeSession, Question } from '../src/core/types'
import { Store } from '../src/main/db'

let dir: string, store: Store
const file = () => join(dir, 'p.db')
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'idfx-')); store = new Store(file()) })
afterEach(() => { store.close(); rmSync(dir, { recursive: true }) })
const question = { id: 'PR-0001', revision: 1, area: 'PR', type: 'multiple_choice', answer: { optionId: 'a' } } as Question
const session = (over: Partial<PracticeSession> = {}): PracticeSession => ({ id: 's1', mode: 'practice', startedAt: '', index: 0, items: [{ questionId: 'PR-0001', revision: 1, response: { optionId: 'a' }, confidence: 'certain', seconds: 4 }], ...over })

it('keeps an open session, answers and settings after a restart', () => {
  store.saveSession('practice', session()); store.submit(session(), question); store.saveSettings({ theme: 'dark', textScale: 1.4, guidebookOffset: 34, testDate: '2027-04-10', weeklyHours: 6 })
  store.close(); store = new Store(file())
  expect(store.sessions().practice?.items[0]).toMatchObject({ correct: true, response: { optionId: 'a' } })
  expect(store.history().attempts).toMatchObject([{ questionId: 'PR-0001', area: 'PR', correct: true }])
  expect(store.settings()).toEqual({ theme: 'dark', textScale: 1.4, guidebookOffset: 34, testDate: '2027-04-10', weeklyHours: 6 })
})
it('keeps the choice to hide the timer, and shows the timer for a file saved before the choice existed', () => {
  store.saveSettings({ theme: 'light', textScale: 1, guidebookOffset: 34 }); expect(store.settings().hideTimer).toBeUndefined()
  store.saveSettings({ ...store.settings(), hideTimer: true }); store.close(); store = new Store(file()); expect(store.settings().hideTimer).toBe(true)
})
it('records a repeated submit once', () => { store.submit(session(), question); store.submit(session(), question); expect(store.history().attempts.length).toBe(1) })
it('saves reports and edits, and undoes them', () => {
  store.setReport('PR-0001', { kind: 'answer', note: 'why' }); store.setEdit('PR-0001', 1, { stem: 'a', explanation: 'b', checked: true }); store.setEdit('PR-0001', 1, { stem: 'c', explanation: 'b', checked: true })
  store.close(); store = new Store(file())
  expect(store.overrides().get('PR-0001')).toMatchObject({ report: { kind: 'answer', note: 'why' }, edit: { base: 1, n: 2, data: { stem: 'c' } } })
  store.setReport('PR-0001', null); store.setEdit('PR-0001', 1, null); expect(store.overrides().size).toBe(0)
})
it('refuses an answer without a confidence level', () => {
  const s = session(); delete s.items[0]!.confidence
  expect(() => store.submit(s, question)).toThrow(); expect(store.history().attempts.length).toBe(0)
})
it('limits text size to the supported range', () => { store.saveSettings({ theme: 'light', textScale: 99, guidebookOffset: 34 }); expect(store.settings().textScale).toBe(1.6) })
it('keeps one open session per mode', () => {
  store.saveSession('practice', session()); store.saveSession('weak', session({ id: 's2', mode: 'weak' })); store.saveSession('practice', null)
  expect(Object.keys(store.sessions())).toEqual(['weak'])
})
it('saves causes, card reviews and lessons', () => {
  store.setCause('PR-0001', 'misread'); store.markLessonRead('L-PR.1', 1, true)
  const h = store.reviewCard({ cardId: 'FC-PR.1-01', due: '2027-01-01T00:00:00.000Z', state: '{}', reviews: 1, lapses: 0 }, 'good')
  expect(h).toMatchObject({ causes: { 'PR-0001': 'misread' }, cards: { 'FC-PR.1-01': { reviews: 1 } }, cardReviews: [{ rating: 'good' }] })
  expect(h.lessons['L-PR.1']?.readAt).toBeTruthy(); expect(store.setCause('PR-0001', null).causes).toEqual({}); expect(store.markLessonRead('L-PR.1', 1, false).lessons['L-PR.1']?.readAt).toBeUndefined()
})
it('upgrades a stage 2 file without losing answers or the open session', () => {
  const old = new DatabaseSync(join(dir, 'old.db'))
  old.exec(`CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
    CREATE TABLE open_session (one INTEGER PRIMARY KEY CHECK (one = 1), data TEXT NOT NULL, saved_at TEXT NOT NULL) STRICT;
    CREATE TABLE attempts (id INTEGER PRIMARY KEY, session_id TEXT NOT NULL, question_id TEXT NOT NULL, revision INTEGER NOT NULL, area TEXT NOT NULL, mode TEXT NOT NULL, response TEXT NOT NULL, correct INTEGER NOT NULL, confidence TEXT NOT NULL, seconds INTEGER NOT NULL, at TEXT NOT NULL, day TEXT NOT NULL, UNIQUE (session_id, question_id)) STRICT;
    INSERT INTO attempts VALUES (1,'s','PR-0001',1,'PR','practice','{}',0,'guess',3,'2026-12-22T00:00:00Z','2026-12-22'), (2,'t','PR-0002',1,'PR','samples','{}',0,'guess',3,'2026-12-22T00:00:00Z','2026-12-22'); PRAGMA user_version = 1`)
  old.prepare('INSERT INTO open_session VALUES (1, ?, ?)').run(JSON.stringify(session()), 'x'); old.close()
  const s = new Store(join(dir, 'old.db'))
  expect(s.history().attempts).toHaveLength(1); expect(s.sessions().practice?.id).toBe('s1'); s.close()
})
it('flags a confusing lesson and clears the flag', () => {
  store.flagLesson('L-EC.3.3', true); store.close(); store = new Store(file())
  expect(store.history().confused['L-EC.3.3']).toBeTruthy(); expect(store.flagLesson('L-EC.3.3', false).confused).toEqual({})
})

it('keeps an open mock exam, records it once at the end, and never opens it again', () => {
  const item = (questionId: string, answered: boolean) => ({ questionId, revision: 1, response: {}, seconds: 9, scored: true, viewed: true, answered, correct: answered })
  const e: MockExam = { id: 'm1', startedAt: 'x', minutes: 180, secondsLeft: 60, index: 0, breaks: 0, leaves: 0, repeated: 0, items: [item('PR-0001', true), item('PR-0002', false)] }
  store.saveMock(e); store.saveMock({ ...e, secondsLeft: 50 }); store.close(); store = new Store(file())
  expect(store.openMock()?.secondsLeft).toBe(50)
  const end = { ...e, finishedAt: new Date().toISOString() }, all = new Map([['PR-0001', question]])
  store.finishMock(end, all); store.finishMock(end, all); store.saveMock(e)
  expect(store.openMock()).toBeUndefined()
  expect(store.history().mocks).toMatchObject([{ id: 'm1', finishedAt: end.finishedAt }])
  // An unanswered question says nothing about a topic, so it is no attempt.
  expect(store.history().attempts).toMatchObject([{ questionId: 'PR-0001', mode: 'mock', correct: true, confidence: undefined }])
})
it('keeps Code Lab and Code Lookup results, also in a file from before they existed', () => {
  store.saveSession('practice', session()); store.submit(session(), question); store.close()
  const old = new DatabaseSync(file()); old.exec('DROP TABLE drills; PRAGMA user_version = 5'); old.close()
  store = new Store(file()); expect(store.history().drills).toEqual([]); expect(store.history().attempts.length).toBe(1)
  store.saveDrill({ kind: 'lookup', item: 'CL-001', correct: true, seconds: 12.4 }); store.saveDrill({ kind: 'lab', item: 'load', correct: false, seconds: 30 })
  store.close(); store = new Store(file())
  expect(store.history().drills).toMatchObject([{ kind: 'lookup', item: 'CL-001', correct: true, seconds: 12 }, { kind: 'lab', item: 'load', correct: false }])
})
