import { useEffect, useRef, useState } from 'react'
import type { BackupInfo, OwnBackup } from '../../core/types'

const n = (x: number, one: string) => `${x.toLocaleString('en-US')} ${x === 1 ? one : `${one}s`}`
const date = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
function holds(i: BackupInfo) {
  const parts = [i.answers && n(i.answers, 'answer'), i.mocks && n(i.mocks, 'finished mock exam'), i.cards && n(i.cards, 'flashcard review'), i.lessons && `${n(i.lessons, 'lesson')} read`].filter(Boolean)
  return `${parts.join(', ') || 'no answers yet'}${i.lastDay ? `, last studied ${date(i.lastDay)}` : ''}`
}
const BUSY = 'Another program may be using the progress file. Try again in a moment.'

/** Saves all progress as one file, and puts one back. */
export function Backup() {
  const [own, setOwn] = useState<OwnBackup[]>([]), [pick, setPick] = useState('')
  const [say, setSay] = useState(''), [error, setError] = useState(''), [ready, setReady] = useState<{ from: string; info: BackupInfo; now: BackupInfo } | null>(null)
  const [busy, setBusy] = useState(false)
  const ask = useRef<HTMLDialogElement>(null)
  useEffect(() => { window.idfx.ownBackups().then(l => { setOwn(l); setPick(l[0]?.name ?? '') }, () => {}) }, [])
  useEffect(() => { if (ready) ask.current?.showModal() }, [ready])

  const save = async () => {
    setSay(''); setError('')
    try { const to = await window.idfx.saveBackup(); if (to) setSay(`Backup saved: ${to}`) } catch { setError('The backup was not saved. Check that the place you chose has room and can be written to.') }
  }
  const read = async (name?: string) => {
    setSay(''); setError('')
    try { const r = await window.idfx.readBackup(name); if (typeof r === 'string') setError(r); else if (r) setReady(r) } catch { setError(BUSY) }
  }
  const restore = async () => {
    // On success the app loads again, so the button stays off.
    setBusy(true)
    try { await window.idfx.restoreBackup() } catch { setBusy(false); ask.current?.close(); setError(`Nothing was changed. ${BUSY}`) }
  }

  return <section aria-labelledby="backup"><h2 id="backup">Backup</h2>
    <p>A backup is one file with your answers, mock exams, flashcards, lessons, mistakes, edited questions and settings. You can restore it on another computer.</p>
    <p className="actions"><button onClick={() => void save()}>Save a backup</button><button onClick={() => void read()}>Restore from a file</button></p>
    {own.length > 0 && <p className="field"><label htmlFor="own-backup">Copies kept by the app</label>
      <span className="actions"><select id="own-backup" value={pick} onChange={e => setPick(e.target.value)}>{own.map(b => <option key={b.name} value={b.name}>{date(b.day)}{b.kind === 'before' ? `, ${b.time ?? ''} before a restore` : ''}</option>)}</select>
        <button onClick={() => void read(pick)}>Restore this copy</button></span></p>}
    <div className="said"><p role="status">{say}</p>{error && <p role="alert" className="bad">{error}</p>}</div>
    <dialog ref={ask} className="ask" aria-labelledby="restore-title" onClose={() => setReady(null)}>
      <h2 id="restore-title">Replace your progress?</h2>
      {ready && <><p><b>The backup:</b> {holds(ready.info)}.</p><p><b>Your progress now:</b> {holds(ready.now)}.</p>
        <p>Everything you have now is replaced, settings included. The app keeps a copy of it first.</p></>}
      <div className="actions"><button className="primary" disabled={busy} onClick={() => void restore()}>Replace my progress</button><button onClick={() => ask.current?.close()}>Cancel</button></div>
    </dialog>
  </section>
}
