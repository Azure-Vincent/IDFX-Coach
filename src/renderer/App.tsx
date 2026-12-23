import { useEffect, useRef, useState } from 'react'
import type { Bootstrap, History, Mode, PracticeSession, Question, Settings } from '../core/types'
import { counts } from '../core/cards'
import { localDay } from '../core/dates'
import { sizeForKey } from '../core/display'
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
  const now = new Date(), cards = counts(p.data.flashcards.filter(f => f.status === 'verified'), p.data.history, now, undefined, undefined, p.data.settings.testDate)
  return <TodayView {...p} dueCards={cards.due + cards.learning + cards.new} dueMistakes={retest(openMistakes(p.data.questions, p.data.history, localDay(now))).length} />
}
/** The screen a session belongs to, and returns to. */
const HOME: Record<Mode, ViewId> = { practice: 'practice', diagnostic: 'today', weak: 'weak', mistakes: 'mistakes', lesson: 'lessons' }

export function App() {
  const [data, setData] = useState<Bootstrap | null>(null)
  const [error, setError] = useState('')
  const [unsaved, setUnsaved] = useState(false)
  const [{ view, param }, setView] = useState<{ view: ViewId; param?: string }>({ view: 'today' })
  const [running, setRunning] = useState<Mode | null>(null)
  // The newest state, kept outside React so that a retry never writes an older one.
  const latest = useRef<Bootstrap | null>(null)
  const change = (part: (d: Bootstrap) => Partial<Bootstrap>) => { if (latest.current) setData(latest.current = { ...latest.current, ...part(latest.current) }) }
  // One write that succeeds says nothing about an earlier one that failed, so only the retry below clears the warning.
  const track = (p: Promise<unknown>) => { p.catch(() => setUnsaved(true)) }
  const saveSettings = (settings: Settings) => { change(() => ({ settings })); track(window.idfx.saveSettings(settings)) }
  const main = useRef<HTMLElement>(null)

  useEffect(() => { window.idfx.bootstrap().then(d => setData(latest.current = d), e => setError(String(e))) }, [])
  useEffect(() => {
    if (!data) return
    const r = document.documentElement
    if (data.settings.theme === 'system') delete r.dataset.theme
    else r.dataset.theme = data.settings.theme
  }, [data?.settings])

  // After a failed save, keep trying until everything is stored. It stops at the first failure, because each one makes the app wait.
  useEffect(() => {
    if (!unsaved) return
    let t = setTimeout(retry, 1000), over = false
    async function retry() {
      try {
        await window.idfx.saveSettings(latest.current!.settings)
        for (const m of Object.keys(HOME) as Mode[]) await window.idfx.saveSession(m, latest.current!.sessions[m] ?? null)
        if (!over) setUnsaved(false)
      } catch { if (!over) t = setTimeout(retry, 1000) }
    }
    return () => { over = true; clearTimeout(t) }
  }, [unsaved])

  // Ctrl with plus, minus or 0 changes the text size setting from any screen. The browser's own zoom keys never act.
  const [said, setSaid] = useState('')
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const now = latest.current?.settings, size = e.ctrlKey && !e.altKey && !e.metaKey && now ? sizeForKey(e.key, now.textScale) : null
      if (size === null) return
      e.preventDefault()
      if (e.repeat) return
      setSaid(`Text size ${Math.round(size * 100)}%`)
      if (size !== now!.textScale) saveSettings({ ...now!, textScale: size })
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [])

  // Left open past midnight, the screens move on to the new day.
  const [, setDay] = useState('')
  useEffect(() => {
    const check = () => setDay(localDay(new Date())), t = setInterval(check, 60_000)
    window.addEventListener('focus', check)
    return () => { clearInterval(t); window.removeEventListener('focus', check) }
  }, [])

  if (error) return <main className="page"><h1>Progress could not be loaded</h1><p>{error}</p></main>
  if (!data) return <main className="page" aria-busy="true"><p>Loading</p></main>

  const save = (mode: Mode, s: PracticeSession | null) => {
    change(d => ({ sessions: { ...d.sessions, [mode]: s ?? undefined } }))
    track(window.idfx.saveSession(mode, s))
  }
  const go = (v: ViewId, p?: string) => { setView({ view: v, param: p }); setRunning(null); window.scrollTo(0, 0); requestAnimationFrame(() => main.current?.focus({ preventScroll: true })) }
  const open = (mode: Mode) => { setView(v => ({ view: HOME[mode], param: v.view === HOME[mode] ? v.param : undefined })); setRunning(mode) }
  const props: ViewProps = {
    data, param, go,
    start: s => { save(s.mode, s); open(s.mode) },
    resume: open,
    onHistory: (history: History) => change(() => ({ history })),
    onQuestion: (q: Question) => change(d => ({ questions: d.questions.map(x => x.id === q.id ? q : x) })),
    onSettings: saveSettings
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
          ? <Practice key={session.id} data={data} session={session} onSave={s => save(s.mode, s)} onHistory={props.onHistory} onQuestion={props.onQuestion} onLeave={leave} onFinish={() => { save(session.mode, null); leave() }} />
          : NAV.find(n => n[0] === view)![2](props)}
      </main>
      <p role="status" className="sr">{said}</p>
    </div>
  )
}
