import { DatabaseSync } from 'node:sqlite'
import type { Attempt, CardState, Cause, Drill, History, LessonProgress, MockExam, Mode, PracticeSession, Question, QuestionEdit, QuestionReport, Rating, Settings } from '../core/types'
import { localDay } from '../core/dates'
import type { Override } from '../core/edits'
import { grade } from '../core/grade'

const MIGRATIONS = [`
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
  CREATE TABLE open_session (one INTEGER PRIMARY KEY CHECK (one = 1), data TEXT NOT NULL, saved_at TEXT NOT NULL) STRICT;
  CREATE TABLE attempts (
    id INTEGER PRIMARY KEY, session_id TEXT NOT NULL, question_id TEXT NOT NULL, revision INTEGER NOT NULL,
    area TEXT NOT NULL, mode TEXT NOT NULL, response TEXT NOT NULL, correct INTEGER NOT NULL,
    confidence TEXT NOT NULL, seconds INTEGER NOT NULL, at TEXT NOT NULL, day TEXT NOT NULL,
    UNIQUE (session_id, question_id)
  ) STRICT;
  CREATE INDEX attempts_question ON attempts (question_id, at);`,
  `CREATE TABLE sessions (mode TEXT PRIMARY KEY, data TEXT NOT NULL, saved_at TEXT NOT NULL) STRICT;
  INSERT INTO sessions SELECT json_extract(data, '$.mode'), data, saved_at FROM open_session;
  DROP TABLE open_session;
  CREATE TABLE causes (question_id TEXT PRIMARY KEY, cause TEXT NOT NULL) STRICT;
  CREATE TABLE cards (card_id TEXT PRIMARY KEY, due TEXT NOT NULL, state TEXT NOT NULL, reviews INTEGER NOT NULL, lapses INTEGER NOT NULL) STRICT;
  CREATE TABLE card_reviews (id INTEGER PRIMARY KEY, card_id TEXT NOT NULL, rating TEXT NOT NULL, at TEXT NOT NULL, day TEXT NOT NULL) STRICT;
  CREATE TABLE lesson_progress (lesson_id TEXT PRIMARY KEY, revision INTEGER NOT NULL, read_at TEXT) STRICT;`,
  // The stage 2 samples are gone, so an open sample session has nowhere to return to.
  `DELETE FROM sessions WHERE mode = 'samples';
  CREATE TABLE reports (question_id TEXT PRIMARY KEY, kind TEXT NOT NULL, note TEXT NOT NULL, at TEXT NOT NULL) STRICT;
  CREATE TABLE edits (question_id TEXT PRIMARY KEY, base INTEGER NOT NULL, n INTEGER NOT NULL, data TEXT NOT NULL) STRICT;`,
  `CREATE TABLE lesson_flags (lesson_id TEXT PRIMARY KEY, at TEXT NOT NULL) STRICT;`,
  `CREATE TABLE mocks (id TEXT PRIMARY KEY, data TEXT NOT NULL, saved_at TEXT NOT NULL, finished_at TEXT) STRICT;`,
  `CREATE TABLE drills (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, item TEXT NOT NULL, correct INTEGER NOT NULL, seconds INTEGER NOT NULL, at TEXT NOT NULL, day TEXT NOT NULL) STRICT;`]


/** Text size as page zoom, kept to the range the layout supports */
export const scale = (n: unknown) => Math.min(1.6, Math.max(0.9, Number(n) || 1))
const DEFAULTS: Settings = { theme: 'system', textScale: 1, guidebookOffset: 34 }

export class Store {
  private db: DatabaseSync
  constructor(file: string) {
    // Waiting blocks the window, so wait briefly and let the interface retry.
    this.db = new DatabaseSync(file, { timeout: 200 })
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL')
    const at = (this.db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version
    if (at > MIGRATIONS.length) throw new Error('This progress file was saved by a newer version of IDFX Coach.')
    MIGRATIONS.slice(at).forEach((sql, i) => this.db.exec(`BEGIN; ${sql} PRAGMA user_version = ${at + i + 1}; COMMIT`))
  }
  close() { this.db.close() }

  settings(): Settings {
    const row = this.db.prepare("SELECT value FROM settings WHERE key = 'app'").get() as { value: string } | undefined
    return { ...DEFAULTS, ...(row && JSON.parse(row.value)) }
  }
  saveSettings(s: Settings) {
    const theme = ['system', 'light', 'dark'].includes(s.theme) ? s.theme : 'system'
    const textScale = scale(s.textScale)
    this.db.prepare("INSERT OR REPLACE INTO settings VALUES ('app', ?)").run(JSON.stringify({
      theme, textScale, hideTimer: s.hideTimer === true || undefined,
      testDate: /^\d{4}-\d{2}-\d{2}$/.test(s.testDate ?? '') ? s.testDate : undefined,
      weeklyHours: s.weeklyHours && s.weeklyHours > 0 ? Math.min(60, s.weeklyHours) : undefined,
      guidebookPath: s.guidebookPath || undefined,
      guidebookOffset: Number.isInteger(s.guidebookOffset) ? s.guidebookOffset : DEFAULTS.guidebookOffset
    }))
  }

  sessions(): Partial<Record<Mode, PracticeSession>> {
    const rows = this.db.prepare('SELECT mode, data FROM sessions').all() as { mode: Mode; data: string }[]
    return Object.fromEntries(rows.map(r => [r.mode, JSON.parse(r.data)]))
  }
  saveSession(mode: Mode, s: PracticeSession | null) {
    if (s) this.db.prepare('INSERT OR REPLACE INTO sessions VALUES (?, ?, ?)').run(mode, JSON.stringify(s), new Date().toISOString())
    else this.db.prepare('DELETE FROM sessions WHERE mode = ?').run(mode)
  }

  /** Grades and records the current item, and saves the session, as one unit. Submitting twice records once. */
  submit(s: PracticeSession, question: Question): History {
    const item = s.items[s.index]!
    if (!item.confidence) throw new Error('Confidence is required')
    item.correct = grade(question, item.response)
    const now = new Date()
    this.db.exec('BEGIN')
    try {
      this.db.prepare(`INSERT OR IGNORE INTO attempts (session_id, question_id, revision, area, mode, response, correct, confidence, seconds, at, day)
        VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(s.id, question.id, question.revision, question.area, s.mode, JSON.stringify(item.response),
        item.correct ? 1 : 0, item.confidence, Math.round(item.seconds), now.toISOString(), localDay(now))
      this.saveSession(s.mode, s)
      this.db.exec('COMMIT')
    } catch (e) { this.db.exec('ROLLBACK'); throw e }
    return this.history()
  }

  openMock(): MockExam | undefined {
    const row = this.db.prepare('SELECT data FROM mocks WHERE finished_at IS NULL ORDER BY saved_at DESC LIMIT 1').get() as { data: string } | undefined
    return row && JSON.parse(row.data)
  }
  /** A finished exam is never written over, so a late save cannot open it again. */
  saveMock(e: MockExam) {
    this.db.prepare(`INSERT INTO mocks VALUES (?, ?, ?, NULL)
      ON CONFLICT (id) DO UPDATE SET data = excluded.data, saved_at = excluded.saved_at WHERE finished_at IS NULL`).run(e.id, JSON.stringify(e), new Date().toISOString())
  }
  /** Stores a graded exam, and an attempt for each answered question, as one unit. An unanswered question is no evidence about a topic, so it is not an attempt. */
  finishMock(e: MockExam, questions: Map<string, Question>): History {
    const at = e.finishedAt!, day = localDay(new Date(at))
    this.db.exec('BEGIN')
    try {
      this.saveMock(e)
      if (this.db.prepare('UPDATE mocks SET finished_at = ? WHERE id = ? AND finished_at IS NULL').run(at, e.id).changes) {
        const add = this.db.prepare(`INSERT OR IGNORE INTO attempts (session_id, question_id, revision, area, mode, response, correct, confidence, seconds, at, day)
          VALUES (?,?,?,?,'mock',?,?,'',?,?,?)`)
        for (const i of e.items) if (i.answered) add.run(e.id, i.questionId, i.revision, questions.get(i.questionId)!.area, JSON.stringify(i.response), i.correct ? 1 : 0, Math.round(i.seconds), at, day)
      }
      this.db.exec('COMMIT')
    } catch (x) { this.db.exec('ROLLBACK'); throw x }
    return this.history()
  }

  saveDrill(d: Pick<Drill, 'kind' | 'item' | 'correct' | 'seconds'>): History {
    const now = new Date()
    this.db.prepare('INSERT INTO drills (kind, item, correct, seconds, at, day) VALUES (?, ?, ?, ?, ?, ?)').run(d.kind, d.item, d.correct ? 1 : 0, Math.round(d.seconds), now.toISOString(), localDay(now))
    return this.history()
  }
  setCause(questionId: string, cause: Cause | null): History {
    if (cause) this.db.prepare('INSERT OR REPLACE INTO causes VALUES (?, ?)').run(questionId, cause)
    else this.db.prepare('DELETE FROM causes WHERE question_id = ?').run(questionId)
    return this.history()
  }
  /** The learner's reports and edits, by question */
  overrides(): Map<string, Override> {
    const out = new Map<string, Override>()
    for (const r of this.db.prepare('SELECT * FROM reports').all() as unknown as (QuestionReport & { question_id: string })[]) out.set(r.question_id, { report: { kind: r.kind, note: r.note, at: r.at } })
    for (const e of this.db.prepare('SELECT * FROM edits').all() as { question_id: string; base: number; n: number; data: string }[]) out.set(e.question_id, { ...out.get(e.question_id), edit: { base: e.base, n: e.n, data: JSON.parse(e.data) } })
    return out
  }
  setReport(questionId: string, r: Pick<QuestionReport, 'kind' | 'note'> | null) {
    if (r) this.db.prepare('INSERT OR REPLACE INTO reports VALUES (?, ?, ?, ?)').run(questionId, r.kind, r.note, new Date().toISOString())
    else this.db.prepare('DELETE FROM reports WHERE question_id = ?').run(questionId)
  }
  /** `base` is the revision in the content files. `n` counts the edits, so an open session notices each one. */
  setEdit(questionId: string, base: number, e: QuestionEdit | null) {
    if (e) this.db.prepare('INSERT INTO edits VALUES (?, ?, 1, ?) ON CONFLICT (question_id) DO UPDATE SET base = excluded.base, n = n + 1, data = excluded.data').run(questionId, base, JSON.stringify(e))
    else this.db.prepare('DELETE FROM edits WHERE question_id = ?').run(questionId)
  }
  reviewCard(c: CardState, rating: Rating): History {
    const now = new Date()
    this.db.exec('BEGIN')
    try {
      this.db.prepare('INSERT OR REPLACE INTO cards VALUES (?, ?, ?, ?, ?)').run(c.cardId, c.due, c.state, c.reviews, c.lapses)
      this.db.prepare('INSERT INTO card_reviews (card_id, rating, at, day) VALUES (?, ?, ?, ?)').run(c.cardId, rating, now.toISOString(), localDay(now))
      this.db.exec('COMMIT')
    } catch (e) { this.db.exec('ROLLBACK'); throw e }
    return this.history()
  }
  markLessonRead(lessonId: string, revision: number, read: boolean): History {
    this.db.prepare('INSERT OR REPLACE INTO lesson_progress VALUES (?, ?, ?)').run(lessonId, revision, read ? new Date().toISOString() : null)
    return this.history()
  }
  flagLesson(lessonId: string, on: boolean): History {
    if (on) this.db.prepare('INSERT OR IGNORE INTO lesson_flags VALUES (?, ?)').run(lessonId, new Date().toISOString())
    else this.db.prepare('DELETE FROM lesson_flags WHERE lesson_id = ?').run(lessonId)
    return this.history()
  }

  history(): History {
    const all = <T>(sql: string) => this.db.prepare(sql).all().map(r => ({ ...r })) as T[]
    const attempts = all<Omit<Attempt, 'correct'> & { correct: number }>(
      "SELECT question_id questionId, area, mode, correct, confidence, seconds, at, day FROM attempts WHERE mode <> 'samples' ORDER BY id")
    return {
      attempts: attempts.map(a => ({ ...a, correct: !!a.correct, confidence: a.confidence || undefined })),
      causes: Object.fromEntries(all<{ q: string; cause: Cause }>('SELECT question_id q, cause FROM causes').map(r => [r.q, r.cause])),
      cards: Object.fromEntries(all<CardState>('SELECT card_id cardId, due, state, reviews, lapses FROM cards').map(c => [c.cardId, c])),
      cardReviews: all('SELECT card_id cardId, rating, at, day FROM card_reviews ORDER BY id'),
      lessons: Object.fromEntries(all<{ lessonId: string; revision: number; readAt: string | null }>('SELECT lesson_id lessonId, revision, read_at readAt FROM lesson_progress')
        .map(l => [l.lessonId, { lessonId: l.lessonId, revision: l.revision, ...(l.readAt && { readAt: l.readAt }) } satisfies LessonProgress])),
      confused: Object.fromEntries(all<{ id: string; at: string }>('SELECT lesson_id id, at FROM lesson_flags').map(r => [r.id, r.at])),
      mocks: all<{ data: string }>('SELECT data FROM mocks WHERE finished_at IS NOT NULL ORDER BY finished_at').map(r => JSON.parse(r.data)),
      drills: all<Omit<Drill, 'correct'> & { correct: number }>('SELECT kind, item, correct, seconds, at, day FROM drills ORDER BY id').map(r => ({ ...r, correct: !!r.correct }))
    }
  }
}
