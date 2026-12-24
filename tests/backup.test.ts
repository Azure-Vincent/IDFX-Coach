import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { CardState, MockExam, PracticeSession, Question } from '../src/core/types'
import { dailyBackup, openProgress, ownBackups, restore, saveBackup, Staged } from '../src/main/backup'
import { Store } from '../src/main/db'

let dir: string, store: Store
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'idfx-')); store = openProgress(dir).store })
afterEach(() => { try { store.close() } catch { /* closed in the test */ } rmSync(dir, { recursive: true, maxRetries: 5 }) })
const db = () => join(dir, 'progress.db')
const question = { id: 'PR-0001', revision: 1, area: 'PR', type: 'multiple_choice', answer: { optionId: 'a' } } as Question
const session = (id: string): PracticeSession => ({ id, mode: 'practice', startedAt: '', index: 0, items: [{ questionId: 'PR-0001', revision: 1, response: { optionId: 'a' }, confidence: 'certain', seconds: 4 }] })
const exam = (id: string) => ({ id, startedAt: '', minutes: 180, secondsLeft: 90, index: 0, breaks: 0, leaves: 0, repeated: 0, finishedAt: '2026-12-01T10:00:00.000Z', items: [{ questionId: 'PR-0001', revision: 1, response: { optionId: 'a' }, seconds: 3, viewed: true, answered: true, correct: true, scored: true }] }) as MockExam
/** Puts something in every table */
function fill(s: Store) {
  s.saveSettings({ theme: 'dark', textScale: 1.2, guidebookOffset: 34, testDate: '2027-04-10', weeklyHours: 6 })
  s.saveSession('practice', session('s1')); s.submit(session('s1'), question)
  s.finishMock(exam('m1'), new Map([[question.id, question]])); s.saveMock({ ...exam('m2'), finishedAt: undefined })
  s.setCause('PR-0001', 'misread'); s.reviewCard({ cardId: 'c', due: '2027-01-01T00:00:00.000Z', state: '{}', reviews: 1, lapses: 0 } as CardState, 'good')
  s.markLessonRead('L-1', 2, true); s.flagLesson('L-1', true); s.setReport('PR-0001', { kind: 'answer', note: 'why "this"?' })
  s.setEdit('PR-0001', 1, { stem: 'a', explanation: 'b', checked: true }); s.saveDrill({ kind: 'lab', item: 'load', correct: true, seconds: 9 })
}
const everything = (s: Store) => JSON.stringify([s.settings(), s.sessions(), s.history(), [...s.overrides()], s.openMock()])

it('brings everything back, on another computer too', () => {
  fill(store); const was = everything(store), file = join(dir, "my 'own' copy é.idfxbackup"); saveBackup(store, file)
  const d = new DatabaseSync(file); const names = (d.prepare("SELECT name FROM sqlite_schema WHERE type = 'table'").all() as { name: string }[]).map(r => r.name)
  for (const t of names) expect((d.prepare(`SELECT count(*) n FROM ${t}`).get() as { n: number }).n, `${t} is part of this test`).toBeGreaterThan(0)
  d.close()
  const other = mkdtempSync(join(tmpdir(), 'idfx-')), there = openProgress(other).store
  there.submit(session('other'), question)
  const staged = new Staged(file, other); expect(staged.info).toMatchObject({ answers: 2, mocks: 1, cards: 1, lessons: 1 })
  restore(there, staged, other); expect(everything(there)).toBe(was); expect(existsSync(staged.file)).toBe(false)
  there.close(); const again = openProgress(other); expect(again.notice).toBeUndefined(); expect(everything(again.store)).toBe(was)
  // The progress that was replaced can be brought back as well
  const [before] = ownBackups(other); expect(before!.kind).toBe('before')
  const undo = new Staged(join(other, 'backups', before!.name), other); expect(undo.info.answers).toBe(1)
  again.store.close(); rmSync(other, { recursive: true, maxRetries: 5 })
})
it('can go on saving after a restore', () => {
  fill(store); const file = join(dir, 'a.idfxbackup'); saveBackup(store, file); restore(store, new Staged(file, dir), dir)
  store.submit(session('s2'), question); expect(store.history().attempts.length).toBe(3)
})
it('replaces an older backup only with a complete one', () => {
  fill(store); const file = join(dir, 'a.idfxbackup'); saveBackup(store, file); const good = readFileSync(file)
  store.submit(session('s2'), question); saveBackup(store, file); expect(new Staged(file, dir).info.answers).toBe(3)
  store.close(); writeFileSync(file, good); expect(() => saveBackup(store, file)).toThrow(); expect(readFileSync(file).equals(good)).toBe(true)
  expect(readdirSync(dir).some(f => f.endsWith('.part'))).toBe(false)
  store = openProgress(dir).store
})
it('refuses what is not a sound backup, and changes nothing', () => {
  fill(store); const was = everything(store), file = join(dir, 'a.idfxbackup'), bad = join(dir, 'b.idfxbackup'); saveBackup(store, file)
  const bytes = readFileSync(file)
  const cases: Record<string, () => void> = {
    text: () => writeFileSync(bad, 'hello'), empty: () => writeFileSync(bad, ''), half: () => writeFileSync(bad, bytes.subarray(0, bytes.length / 2)),
    scrambled: () => { const b = Buffer.from(bytes); b.fill(0x5a, 4096, 20480); writeFileSync(bad, b) },
    'other database': () => { rmSync(bad, { force: true }); const d = new DatabaseSync(bad); d.exec('CREATE TABLE t (a); PRAGMA user_version = 3'); d.close() },
    'broken text inside': () => { copyFileSync(file, bad); const d = new DatabaseSync(bad); d.exec("UPDATE mocks SET data = '{'"); d.close() }
  }
  for (const [name, make] of Object.entries(cases)) { make(); expect(() => new Staged(bad, dir), name).toThrow('not a complete IDFX Coach backup') }
  expect(() => new Staged(join(dir, 'none'), dir)).toThrow('could not be read')
  copyFileSync(file, bad); const d = new DatabaseSync(bad); d.exec('PRAGMA user_version = 99'); d.close()
  expect(() => new Staged(bad, dir)).toThrow('newer version'); expect(everything(store)).toBe(was)
})
it('restores all or nothing', () => {
  fill(store); const was = everything(store), file = join(dir, 'a.idfxbackup'); saveBackup(store, file)
  const d = new DatabaseSync(file); d.exec('DROP TABLE drills; CREATE TABLE drills (id INTEGER PRIMARY KEY)'); d.close()
  expect(() => store.replaceWith(file)).toThrow(); expect(everything(store)).toBe(was)
  store.submit(session('s2'), question)
})
it('leaves the backup file itself untouched, and accepts one from an older version', () => {
  fill(store); const file = join(dir, 'a.idfxbackup'); saveBackup(store, file)
  const d = new DatabaseSync(file); d.exec('DROP TABLE drills; PRAGMA user_version = 5'); d.close(); const bytes = readFileSync(file)
  restore(store, new Staged(file, dir), dir); expect(readFileSync(file).equals(bytes)).toBe(true); expect(store.history().attempts.length).toBe(2); expect(store.history().drills).toEqual([])
})
it('keeps one copy a day for the last seven days of use, and none of an empty file', () => {
  expect(dailyBackup(store, dir)).toBe(false); fill(store)
  for (let i = 1; i <= 10; i++) { const day = new Date(2027, 0, i * 3, 9); expect(dailyBackup(store, dir, day)).toBe(true); expect(dailyBackup(store, dir, day)).toBe(false) }
  expect(ownBackups(dir).map(b => b.day)).toEqual(['30', '27', '24', '21', '18', '15', '12'].map(x => `2027-01-${x}`))
})
it('goes back to the newest good copy when the progress file is damaged', () => {
  fill(store); dailyBackup(store, dir, new Date(2027, 0, 1)); const was = everything(store)
  store.submit(session('s2'), question); dailyBackup(store, dir, new Date(2027, 0, 2)); store.close()
  writeFileSync(join(dir, 'backups', 'auto-2027-01-02.idfxbackup'), 'damaged too'); writeFileSync(db(), 'garbage'.repeat(2000))
  const r = openProgress(dir); store = r.store; expect(r.notice).toContain('January 1, 2027'); expect(everything(store)).toBe(was)
  expect(readdirSync(dir).filter(f => f.startsWith('progress-damaged-')).length).toBe(1)
})
it('finds damage in the middle of the file too', () => {
  for (let i = 0; i < 400; i++) store.submit(session(`s${i}`), question)
  dailyBackup(store, dir); store.close(); const b = readFileSync(db()); b.fill(0x5a, 8192, 24576); writeFileSync(db(), b)
  const r = openProgress(dir); store = r.store; expect(r.notice).toBeTruthy(); expect(store.history().attempts.length).toBe(400)
})
it('starts afresh when there is no copy, and keeps the damaged file', () => {
  store.close(); writeFileSync(db(), 'garbage'.repeat(2000)); const r = openProgress(dir); store = r.store
  expect(r.notice).toContain('no copy'); expect(store.history().attempts).toEqual([])
})
it('does not take a locked or newer file for a damaged one', () => {
  fill(store); store.close(); const d = new DatabaseSync(db()); d.exec('BEGIN IMMEDIATE'); const r = openProgress(dir); expect(r.notice).toBeUndefined(); r.store.close()
  d.exec('ROLLBACK; PRAGMA user_version = 99'); d.close(); expect(() => openProgress(dir)).toThrow('newer version')
})
it('lets go of a file that it could not open', () => {
  store.close(); writeFileSync(db(), 'garbage'.repeat(2000)); expect(() => new Store(db())).toThrow()
  if (process.platform === 'linux') expect(readdirSync('/proc/self/fd').filter(fd => { try { return readlinkSync(`/proc/self/fd/${fd}`) === db() } catch { return false } })).toEqual([])
  rmSync(db()); store = openProgress(dir).store
})
it('goes back to a copy when the progress file is missing or empty', () => {
  fill(store); dailyBackup(store, dir); const was = everything(store); store.close()
  for (const lose of [() => rmSync(db()), () => writeFileSync(db(), '')]) { lose(); const r = openProgress(dir); expect(r.notice).toContain('missing'); expect(everything(r.store)).toBe(was); r.store.close() }
  store = openProgress(dir).store
})
it('does not start with less when a copy cannot be read just now', () => {
  fill(store); dailyBackup(store, dir); store.close(); const bytes = 'garbage'.repeat(2000); writeFileSync(db(), bytes)
  const read = vi.spyOn(Store, 'readBackup').mockImplementation(() => { throw Object.assign(new Error('disk I/O error'), { errcode: 10 }) })
  expect(() => openProgress(dir)).toThrow('could not be read'); expect(readFileSync(db(), 'utf8')).toBe(bytes); read.mockRestore()
  const r = openProgress(dir); store = r.store; expect(store.history().attempts.length).toBe(2)
})
it('does not call a disk that fails to read a damaged file', () => {
  const d = (store as unknown as { db: DatabaseSync }).db, say = (quick_check: string) => vi.spyOn(d, 'prepare').mockReturnValue({ all: () => [{ quick_check }] } as never)
  say('Tree 2: unable to get the page. error code=8458'); expect(() => store.check()).not.toThrow(); vi.restoreAllMocks()
  for (const bad of ['Tree 2: unable to get the page. error code=11', 'row 3 missing from index']) { say(bad); expect(() => store.check()).toThrow('damaged'); vi.restoreAllMocks() }
})
it('counts a restore as done once the progress is replaced, even if tidying up fails', () => {
  fill(store); const file = join(dir, 'a.idfxbackup'); saveBackup(store, file); store.submit(session('s2'), question)
  const staged = new Staged(file, dir); staged.discard = () => { throw new Error('held') }
  vi.spyOn(console, 'warn').mockImplementation(() => {}); restore(store, staged, dir); vi.restoreAllMocks(); expect(store.history().attempts.length).toBe(2)
})
it('goes back to the restored progress, not to what it replaced', () => {
  store.submit(session('old'), question); dailyBackup(store, dir); const small = join(dir, 'small.idfxbackup'); saveBackup(store, small)
  for (let i = 0; i < 20; i++) store.submit(session(`s${i}`), question); const big = join(dir, 'big.idfxbackup'); saveBackup(store, big)
  restore(store, new Staged(small, dir), dir); restore(store, new Staged(big, dir), dir)
  store.close(); writeFileSync(db(), 'garbage'.repeat(2000)); store = openProgress(dir).store; expect(store.history().attempts.length).toBe(21)
})
it('is not led astray by copies from a clock that was wrong', () => {
  store.submit(session('a'), question); for (let i = 1; i <= 7; i++) dailyBackup(store, dir, new Date(2035, 0, i))
  const now = new Date(2027, 0, 5, 9); for (let i = 0; i < 9; i++) store.submit(session(`s${i}`), question)
  expect(dailyBackup(store, dir, now)).toBe(true); store.close(); writeFileSync(db(), 'garbage'.repeat(2000))
  const r = openProgress(dir, now); store = r.store; expect(r.notice).toContain('January 5, 2027'); expect(store.history().attempts.length).toBe(10)
})
