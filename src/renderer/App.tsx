import { useEffect, useRef, useState } from 'react'
import type { Bootstrap, History, MockExam, Mode, PracticeSession, Question, Settings } from '../core/types'
import { counts } from '../core/cards'
import { localDay } from '../core/dates'
import { sizeForKey } from '../core/display'
import { openMistakes, retest } from '../core/mistakes'
import { leave as leaveMock, refit } from '../core/mock'
import { Home } from './Home'
import { MockRun } from './MockRun'
import { Practice } from './Practice'
import type { ViewId, ViewProps } from './view'
import { CardsView } from './views/CardsView'
import { LabView } from './views/LabView'
import { LessonsView } from './views/LessonsView'
import { LookupView } from './views/LookupView'
import { MistakesView } from './views/MistakesView'
import { MockView } from './views/MockView'
import { ReadingView } from './views/ReadingView'
import { SettingsView } from './views/SettingsView'
import { TodayView } from './views/TodayView'
import { WeakView } from './views/WeakView'

const NAV: [ViewId, string, (p: ViewProps) => React.ReactNode][] = [
  ['today', 'Today', p => <Today {...p} />], ['lessons', 'Lessons', p => <LessonsView {...p} />], ['practice', 'Practice', p => <Home {...p} />],
  ['reading', 'Plan Reading', p => <ReadingView {...p} />], ['lab', 'Code Lab', p => <LabView {...p} />], ['lookup', 'Code Lookup', p => <LookupView {...p} />],
  ['weak', 'Weak spots', p => <WeakView {...p} />], ['cards', 'Flashcards', p => <CardsView {...p} />], ['mistakes', 'Mistakes', p => <MistakesView {...p} />], ['mock', 'Mock exam', p => <MockView {...p} />], ['settings', 'Settings', p => <SettingsView {...p} />]]
function Today(p: ViewProps) {
  const now = new Date(), cards = counts(p.data.flashcards.filter(f => f.status === 'verified'), p.data.history, now, undefined, undefined, p.data.settings.testDate)
  return <TodayView {...p} dueCards={cards.due + cards.learning + cards.new} dueMistakes={retest(openMistakes(p.data.questions, p.data.history, localDay(now))).length} />
}
/** The screen a session belongs to, and returns to. */
const HOME: Record<Mode, ViewId> = { practice: 'practice', diagnostic: 'today', weak: 'weak', mistakes: 'mistakes', lesson: 'lessons', reading: 'reading' }

export function App() {
  const [data, setData] = useState<Bootstrap | null>(null)
  const [error, setError] = useState('')
  const [unsaved, setUnsaved] = useState(false)
  const [{ view, param }, setView] = useState<{ view: ViewId; param?: string }>({ view: 'today' })
  const [running, setRunning] = useState<Mode | null>(null)
  const [sitting, setSitting] = useState(false)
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
      const stored = latest.current
      try {
        await window.idfx.saveSettings(latest.current!.settings)
        for (const m of Object.keys(HOME) as Mode[]) await window.idfx.saveSession(m, latest.current!.sessions[m] ?? null)
        if (latest.current!.mock) await window.idfx.saveMock(latest.current!.mock)
        // Something newer may have failed in the meantime.
        if (!over && latest.current !== stored) t = setTimeout(retry, 200)
        else if (!over) setUnsaved(false)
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
  const saveMock = (mock: MockExam) => { change(() => ({ mock })); track(window.idfx.saveMock(mock)) }
  const go = (v: ViewId, p?: string) => { setView({ view: v, param: p }); setRunning(null); window.scrollTo(0, 0); requestAnimationFrame(() => main.current?.focus({ preventScroll: true })) }
  const open = (mode: Mode) => { setView(v => ({ view: HOME[mode], param: v.view === HOME[mode] ? v.param : undefined })); setRunning(mode) }
  const props: ViewProps = {
    data, param, go,
    start: s => { save(s.mode, s); open(s.mode) },
    resume: open,
    sit: e => { saveMock(e); setSitting(true) },
    onHistory: (history: History) => change(() => ({ history })),
    onQuestion: (q: Question) => change(d => {
      const questions = d.questions.map(x => x.id === q.id ? q : x)
      return { questions, ...(d.mock && { mock: refit(d.mock, new Map(questions.map(x => [x.id, x]))) }) }
    }),
    onSettings: saveSettings
  }
  // The exam takes the whole window: no other section can be opened while its clock runs.
  if (sitting && data.mock) return <div className="app solo"><main ref={main} tabIndex={-1}>
    {unsaved && <p role="alert" className="alert">Your latest change is not saved yet. IDFX Coach will keep trying. Close any backup or sync tool that may be using its files.</p>}
    <MockRun key={data.mock.id} data={data} exam={data.mock} onSave={saveMock} onLeave={e => { saveMock(leaveMock(e)); setSitting(false); go('mock') }}
      onDone={(history, id) => { change(() => ({ history, mock: undefined })); setSitting(false); go('mock', id) }} />
  </main><p role="status" className="sr">{said}</p></div>
  const session = running && data.sessions[running]
  const leave = () => go(HOME[running!], session?.lessonId ?? param)

  return (
    <div className="app">
      <nav aria-label="Sections">
        <strong>IDFX Coach</strong>
        {NAV.map(([id, label]) => <button key={id} aria-current={view === id ? 'page' : undefined} onClick={() => go(id)}>{label}</button>)}
      </nav>
      <main ref={main} tabIndex={-1}>
        {data.notice && <div role="alert" className="notice"><p>{data.notice}</p><button onClick={() => { change(() => ({ notice: undefined })); main.current?.focus({ preventScroll: true }) }}>Dismiss</button></div>}
        {unsaved && <p role="alert" className="alert">Your latest change is not saved yet. IDFX Coach will keep trying. Close any backup or sync tool that may be using its files.</p>}
        {session
          ? <Practice key={session.id} data={data} session={session} onSave={s => save(s.mode, s)} onHistory={props.onHistory} onQuestion={props.onQuestion} onLeave={leave} onFinish={() => { save(session.mode, null); leave() }} />
          : NAV.find(n => n[0] === view)![2](props)}
      </main>
      <p role="status" className="sr">{said}</p>
    </div>
  )
}
