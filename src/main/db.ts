import { DatabaseSync } from 'node:sqlite'
import type { AreaId, PracticeSession, Progress, Question, Settings } from '../core/types'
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
  CREATE INDEX attempts_question ON attempts (question_id, at);`]

const DEFAULTS: Settings = { theme: 'system', textScale: 1 }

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
    const textScale = Math.min(1.6, Math.max(0.9, Number(s.textScale) || 1))
    this.db.prepare("INSERT OR REPLACE INTO settings VALUES ('app', ?)").run(JSON.stringify({ theme, textScale }))
  }

  session(): PracticeSession | null {
    const row = this.db.prepare('SELECT data FROM open_session').get() as { data: string } | undefined
    return row ? JSON.parse(row.data) : null
  }
  saveSession(s: PracticeSession | null) {
    if (s) this.db.prepare('INSERT OR REPLACE INTO open_session VALUES (1, ?, ?)').run(JSON.stringify(s), new Date().toISOString())
    else this.db.exec('DELETE FROM open_session')
  }

  /** Grades and records the current item, and saves the session, as one unit. Submitting twice records once. */
  submit(s: PracticeSession, question: Question): Progress {
    const item = s.items[s.index]!
    if (!item.confidence) throw new Error('Confidence is required')
    item.correct = grade(question, item.response)
    const now = new Date()
    const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    this.db.exec('BEGIN')
    try {
      this.db.prepare(`INSERT OR IGNORE INTO attempts (session_id, question_id, revision, area, mode, response, correct, confidence, seconds, at, day)
        VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(s.id, question.id, question.revision, question.area, s.mode, JSON.stringify(item.response),
        item.correct ? 1 : 0, item.confidence, Math.round(item.seconds), now.toISOString(), day)
      this.saveSession(s)
      this.db.exec('COMMIT')
    } catch (e) { this.db.exec('ROLLBACK'); throw e }
    return this.progress()
  }

  progress(): Progress {
    const t = this.db.prepare(`SELECT COALESCE(SUM(mode='practice'),0) total, COALESCE(SUM(mode='practice' AND correct),0) correct,
      COALESCE(SUM(mode='samples'),0) sampleTotal, COUNT(DISTINCT day) days FROM attempts`).get() as unknown as Omit<Progress, 'areas' | 'recent'>
    const areas = this.db.prepare(`SELECT area, COUNT(*) answered, SUM(correct) correct FROM attempts WHERE mode='practice' GROUP BY area`).all() as unknown as { area: AreaId; answered: number; correct: number }[]
    const recent = this.db.prepare('SELECT question_id questionId, correct, confidence, at, mode FROM attempts ORDER BY id DESC LIMIT 12').all() as unknown as (Omit<Progress['recent'][0], 'correct'> & { correct: number })[]
    return { ...t, areas: areas.map(a => ({ ...a })), recent: recent.map(r => ({ ...r, correct: !!r.correct })) }
  }
}
