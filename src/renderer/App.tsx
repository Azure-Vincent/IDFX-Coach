import { useEffect, useRef, useState } from 'react'
import type { Bootstrap, PracticeSession, Progress, Settings } from '../core/types'
import { Home } from './Home'
import { Practice } from './Practice'
import { ProgressView } from './ProgressView'
import { SettingsView } from './SettingsView'

type View = 'practice' | 'progress' | 'settings'
const NAV: [View, string][] = [['practice', 'Practice'], ['progress', 'Progress'], ['settings', 'Settings']]

export function App() {
  const [data, setData] = useState<Bootstrap | null>(null)
  const [error, setError] = useState('')
  const [unsaved, setUnsaved] = useState(false)
  const [view, setView] = useState<View>('practice')
  const [session, setSession] = useState<PracticeSession | null>(null)
  const [running, setRunning] = useState(false)
  const track = (p: Promise<unknown>) => { p.then(() => setUnsaved(false), () => setUnsaved(true)) }
  const main = useRef<HTMLElement>(null)

  useEffect(() => { window.idfx.bootstrap().then(b => { setData(b); setSession(b.session) }, e => setError(String(e))) }, [])
  useEffect(() => {
    if (!data) return
    const r = document.documentElement
    if (data.settings.theme === 'system') delete r.dataset.theme
    else r.dataset.theme = data.settings.theme
  }, [data?.settings])

  // After a failed save, keep trying until the latest state is stored.
  useEffect(() => {
    if (!unsaved || !data) return
    const t = setInterval(() => track(Promise.all([window.idfx.saveSession(session), window.idfx.saveSettings(data.settings)])), 1000)
    return () => clearInterval(t)
  }, [unsaved, session, data?.settings])

  if (error) return <main className="page"><h1>Progress could not be loaded</h1><p>{error}</p></main>
  if (!data) return <main className="page" aria-busy="true"><p>Loading</p></main>

  const save = (s: PracticeSession | null) => {
    setSession(s)
    track(window.idfx.saveSession(s))
  }
  const go = (v: View) => { setView(v); setRunning(false); requestAnimationFrame(() => main.current?.focus()) }

  return (
    <div className="app">
      <nav aria-label="Sections">
        <strong>IDFX Coach</strong>
        {NAV.map(([id, label]) => <button key={id} aria-current={view === id ? 'page' : undefined} onClick={() => go(id)}>{label}</button>)}
      </nav>
      <main ref={main} tabIndex={-1}>
        {unsaved && <p role="alert" className="alert">Your latest change is not saved yet. IDFX Coach will keep trying. Close any backup or sync tool that may be using its files.</p>}
        {view === 'practice' && (running && session
          ? <Practice data={data} session={session} onSave={save}
              onProgress={(progress: Progress) => setData(d => d && { ...d, progress })}
              onLeave={() => go('practice')} onFinish={() => { save(null); go('practice') }} />
          : <Home data={data} session={session} onResume={() => setRunning(true)} onStart={s => { save(s); setRunning(true) }} />)}
        {view === 'progress' && <ProgressView data={data} />}
        {view === 'settings' && <SettingsView settings={data.settings} version={data.version}
          onChange={(settings: Settings) => { setData({ ...data, settings }); track(window.idfx.saveSettings(settings)) }} />}
      </main>
    </div>
  )
}
