import { copyFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { BackupInfo, OwnBackup } from '../core/types'
import { localDay } from '../core/dates'
import { Store } from './db'

export const EXTENSION = 'idfxbackup'
const DAYS = 7, BEFORE = 20
const NAME = /^(auto|before-restore)-(\d{4}-\d{2}-\d{2})(?:T(\d\d)-(\d\d)-\d\d)?\.idfxbackup$/
const two = (n: number) => String(n).padStart(2, '0')
const stamp = (now: Date) => `${localDay(now)}T${two(now.getHours())}-${two(now.getMinutes())}-${two(now.getSeconds())}`
const folder = (dir: string) => join(dir, 'backups')
const auto = (dir: string, now: Date) => join(folder(dir), `auto-${localDay(now)}.${EXTENSION}`)
const gone = (file: string) => ['', '-wal', '-shm', '-journal'].forEach(end => rmSync(file + end, { force: true }))
/** For work that is welcome but must not undo or hide what already succeeded */
const attempt = (f: () => void) => { try { f() } catch (e) { console.warn('Skipped:', e) } }

/** Writes a complete copy beside the target first, so that a full disk or a crash never leaves half a backup under the right name. */
export function saveBackup(store: Store, to: string) {
  const part = `${to}.part`
  rmSync(part, { force: true })
  try { store.copyTo(part); renameSync(part, to) } catch (e) { rmSync(part, { force: true }); throw e }
}

/** The app's own copies, newest first */
export function ownBackups(dir: string): OwnBackup[] {
  if (!existsSync(folder(dir))) return []
  return readdirSync(folder(dir)).flatMap((name): OwnBackup[] => { const m = NAME.exec(name); return m ? [{ name, kind: m[1] === 'auto' ? 'auto' : 'before', day: m[2]!, ...(m[3] && { time: `${m[3]}:${m[4]}` }) }] : [] })
    .sort((a, b) => b.day.localeCompare(a.day) || b.name.localeCompare(a.name))
}
/** Copies dated in the future come from a clock that was wrong. They do not count, so they cannot push out the real ones. */
const prune = (dir: string, kind: OwnBackup['kind'], keep: number, now: Date) => ownBackups(dir).filter(b => b.kind === kind && b.day <= localDay(now)).slice(keep).forEach(b => rmSync(join(folder(dir), b.name), { force: true }))

/** Keeps one copy for each day the app is used. An empty progress file is not copied, so it cannot push out the good ones. */
export function dailyBackup(store: Store, dir: string, now = new Date()): boolean {
  const to = auto(dir, now), has = store.summary()
  if (existsSync(to) || !(has.answers || has.mocks || has.cards || has.lessons)) return false
  mkdirSync(folder(dir), { recursive: true })
  saveBackup(store, to); attempt(() => prune(dir, 'auto', DAYS, now))
  return true
}

/** A file that is not a sound backup, as opposed to one that could not be read just now */
class Unsound extends Error {}
const says = (e: unknown) => {
  const { code, errcode } = e as { code?: string; errcode?: number }
  return code === 'ENOSPC' || ((errcode ?? 0) & 255) === 13 ? 'There is not enough room on the disk.' : 'That file could not be read. Another program may be using it.'
}
/** Busy, locked, out of memory, read-only, disk error, full, cannot open */
const PASSING = [5, 6, 7, 8, 10, 13, 14]

/** Reads a backup through a private copy, so the file itself is never changed, not even to bring it up to date. Throws a message for the learner. */
export class Staged {
  readonly file: string
  readonly info: BackupInfo
  constructor(from: string, dir: string) {
    this.file = join(dir, 'restore.tmp')
    try { gone(this.file); copyFileSync(from, this.file) } catch (e) { attempt(() => this.discard()); throw new Error(says(e)) }
    let copy: Store | undefined
    try {
      copy = Store.readBackup(this.file)
      this.info = copy.summary()
      copy.close()
    } catch (e) {
      attempt(() => copy?.close()); attempt(() => this.discard())
      if (e instanceof Error && e.message.includes('newer version')) throw new Error('This backup was saved by a newer version of IDFX Coach. Update the app first.')
      if (PASSING.includes(((e as { errcode?: number }).errcode ?? 0) & 255)) throw new Error(says(e))
      throw new Unsound('That file is not a complete IDFX Coach backup.')
    }
  }
  discard() { gone(this.file) }
}

/** Replaces all progress with the staged backup. The progress it replaces is kept as a copy. If this throws, nothing was replaced. */
export function restore(store: Store, staged: Staged, dir: string, now = new Date()) {
  mkdirSync(folder(dir), { recursive: true })
  saveBackup(store, join(folder(dir), `before-restore-${stamp(now)}.${EXTENSION}`))
  store.replaceWith(staged.file)
  attempt(() => staged.discard())
  // Today's own copy still holds the replaced progress, and a recovery would go back to it.
  attempt(() => saveBackup(store, auto(dir, now)))
  attempt(() => prune(dir, 'before', BEFORE, now)); attempt(() => prune(dir, 'auto', DAYS, now))
}

const DAY = { month: 'long', day: 'numeric', year: 'numeric' } as const
/** Opens the progress file. A damaged one is set aside, never deleted, and the newest good copy takes its place.
    The copy is made ready first and moved in last, so stopping at any point leaves either the damaged file or none, and the next start tries again. */
export function openProgress(dir: string, now = new Date()): { store: Store; notice?: string } {
  const file = join(dir, 'progress.db'), today = localDay(now), own = ownBackups(dir)
  const missing = !existsSync(file) || statSync(file).size === 0
  if (!missing || !own.length) {
    let store: Store | undefined
    try { store = new Store(file); store.check(); return { store } } catch (e) { attempt(() => store?.close()); if (!Store.isDamage(e)) throw e }
  }
  // Daily copies first, then those from before a restore, and copies from a wrong clock last
  const rank = (b: OwnBackup) => (b.day > today ? 2 : 0) + (b.kind === 'before' ? 1 : 0)
  let staged: Staged | undefined, from: OwnBackup | undefined
  for (const b of own.sort((a, b) => rank(a) - rank(b))) {
    // Only an unsound copy is passed over. If one cannot be read just now, starting with less would hide progress that is still there.
    try { staged = new Staged(join(folder(dir), b.name), dir); from = b; break } catch (e) { if (!(e instanceof Unsound)) throw e }
  }
  const aside = `progress-damaged-${stamp(now)}.db`, kept = existsSync(file) ? ` The old file is kept as ${aside}.` : ''
  for (const end of ['-wal', '-shm', '']) if (existsSync(file + end)) renameSync(file + end, join(dir, aside + end))
  if (staged) renameSync(staged.file, file)
  const what = missing ? 'Your progress file was missing' : 'Your progress file was damaged'
  return { store: new Store(file), notice: from
    ? `${what}, so IDFX Coach went back to its copy from ${new Date(`${from.day}T12:00:00`).toLocaleDateString('en-US', DAY)}. Anything after that copy is missing.${kept}`
    : `${what} and there was no copy to go back to, so IDFX Coach started a new one.${kept} If you saved a backup, restore it in Settings.` }
}
