import { useEffect, useRef, useState } from 'react'
import type { Bootstrap, History, Mode, PracticeSession, Settings } from '../core/types'
import { counts } from '../core/cards'
import { localDay } from '../core/dates'
import { openMistakes, retest } from '../core/mistakes'
import { Home } from './Home'
import { Practice } from './Practice'
import type { ViewId, ViewProps } from './view'
import { CardsView } from './views/CardsView'
import { LessonsView } from './views/LessonsView'
import { MistakesView } from './views/MistakesView'
import { SettingsView } from './views/SettingsView'
import { TodayView } from './views/TodayView'
import { WeakView } from './views/WeakView'

const NAV: [ViewId, string, (p: ViewProps) => React.ReactNode][] = [
  ['today', 'Today', p => <Today {...p} />], ['lessons', 'Lessons', p => <LessonsView {...p} />], ['practice', 'Practice', p => <Home {...p} />],
  ['weak', 'Weak spots', p => <WeakView {...p} />], ['cards', 'Flashcards', p => <CardsView {...p} />], ['mistakes', 'Mistakes', p => <MistakesView {...p} />], ['settings', 'Settings', p => <SettingsView {...p} />]]
function Today(p: ViewProps) {
  const now = new Date(), cards = counts(p.data.flashcards.filter(f => f.status === 'verified'), p.data.history, now)
  return <TodayView {...p} dueCards={cards.due + cards.learning + cards.new} dueMistakes={retest(openMistakes(p.data.questions, p.data.history, localDay(now))).length} />
}
/** The screen a session belongs to, and returns to. */
const HOME: Record<Mode, ViewId> = { practice: 'practice', samples: 'practice', weak: 'weak', mistakes: 'mistakes', lesson: 'lessons' }

export function App() {
  const [data, setData] = useState<Bootstrap | null>(null)
  const [error, setError] = useState('')
  const [unsaved, setUnsaved] = useState(false)
  const [{ view, param }, setView] = useState<{ view: ViewId; param?: string }>({ view: 'today' })
  const [running, setRunning] = useState<Mode | null>(null)
  const track = (p: Promise<unknown>) => { p.then(() => setUnsaved(false), () => setUnsaved(true)) }
  const main = useRef<HTMLElement>(null)

  useEffect(() => { window.idfx.bootstrap().then(setData, e => setError(String(e))) }, [])
  useEffect(() => {
    if (!data) return
    const r = document.documentElement
    if (data.settings.theme === 'system') delete r.dataset.theme
    else r.dataset.theme = data.settings.theme
  }, [data?.settings])

  // After a failed save, keep trying until the latest state is stored.
  useEffect(() => {
    if (!unsaved || !data) return
    const t = setInterval(() => track(Promise.all([
      ...(['practice', 'weak', 'mistakes', 'lesson', 'samples'] as Mode[]).map(m => window.idfx.saveSession(m, data.sessions[m] ?? null)),
      window.idfx.saveSettings(data.settings)])), 1000)
    return () => clearInterval(t)
  }, [unsaved, data?.sessions, data?.settings])

  if (error) return <main className="page"><h1>Progress could not be loaded</h1><p>{error}</p></main>
  if (!data) return <main className="page" aria-busy="true"><p>Loading</p></main>

  const save = (mode: Mode, s: PracticeSession | null) => {
    setData(d => d && { ...d, sessions: { ...d.sessions, [mode]: s ?? undefined } })
    track(window.idfx.saveSession(mode, s))
  }
  const go = (v: ViewId, p?: string) => { setView({ view: v, param: p }); setRunning(null); window.scrollTo(0, 0); requestAnimationFrame(() => main.current?.focus({ preventScroll: true })) }
  const open = (mode: Mode) => { setView(v => ({ view: HOME[mode], param: v.view === HOME[mode] ? v.param : undefined })); setRunning(mode) }
  const props: ViewProps = {
    data, param, go,
    start: s => { save(s.mode, s); open(s.mode) },
    resume: open,
    onHistory: (history: History) => setData(d => d && { ...d, history }),
    onSettings: (settings: Settings) => { setData(d => d && { ...d, settings }); track(window.idfx.saveSettings(settings)) }
  }
  const session = running && data.sessions[running]
  const leave = () => go(HOME[running!], session?.lessonId ?? param)

  return (
    <div className="app">
      <nav aria-label="Sections">
        <strong>IDFX Coach</strong>
        {NAV.map(([id, label]) => <button key={id} aria-current={view === id ? 'page' : undefined} onClick={() => go(id)}>{label}</button>)}
      </nav>
      <main ref={main} tabIndex={-1}>
        {unsaved && <p role="alert" className="alert">Your latest change is not saved yet. IDFX Coach will keep trying. Close any backup or sync tool that may be using its files.</p>}
        {session
          ? <Practice key={session.id} data={data} session={session} onSave={s => save(s.mode, s)} onHistory={props.onHistory} onLeave={leave} onFinish={() => { save(session.mode, null); leave() }} />
          : NAV.find(n => n[0] === view)![2](props)}
      </main>
    </div>
  )
}
