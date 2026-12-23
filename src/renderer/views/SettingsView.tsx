import { useRef, useState } from 'react'
import { TEXT_SIZES } from '../../core/display'
import type { Settings } from '../../core/types'
import type { ViewProps } from '../view'
import { ScheduleForm } from './ScheduleForm'
import './settings.css'

export function SettingsView({ data: { settings, version }, onSettings: onChange }: ViewProps) {
  return <div className="page settings"><h1>Settings</h1>
    <h2>Display</h2>
    <fieldset className="chips"><legend>Theme</legend>{([['system', 'Match Windows'], ['light', 'Light'], ['dark', 'Dark']] as const).map(([v, l]) =>
      <label key={v}><input type="radio" name="theme" checked={settings.theme === v} onChange={() => onChange({ ...settings, theme: v })} />{l}</label>)}</fieldset>
    <p className="field"><label htmlFor="size">Text size</label><select id="size" value={settings.textScale} onChange={e => onChange({ ...settings, textScale: Number(e.target.value) })}>
      {TEXT_SIZES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></p>
    <div className="sample" role="group" aria-label="Sample text"><p>A client asks for a quieter meeting room. What should the designer ask first?</p>
      <p>Questions look like the line above. Lessons and explanations look like this one. Choose a size you can read without leaning in.</p></div>
    <p className="soft">On any screen, Ctrl with plus or minus changes the size, and Ctrl with 0 returns to 100%.</p>
    <h2>Practice</h2>
    <p className="chips"><label><input type="checkbox" checked={!settings.hideTimer} aria-describedby="timer-help" onChange={e => onChange({ ...settings, hideTimer: !e.target.checked })} />Show the running timer on questions</label></p>
    <p id="timer-help" className="soft">Your time is recorded either way, for your pace on Today.</p>
    <h2>Test date and study time</h2>
    <ScheduleForm settings={settings} onSettings={onChange} />
    <Guidebook settings={settings} onChange={onChange} />
    <h2>About</h2>
    <p className="soft">Version {version}. IDFX Coach works offline and sends nothing. It is not affiliated with CIDQ, and its questions are original, not real exam items.</p></div>
}

function Guidebook({ settings, onChange }: { settings: Settings; onChange: (s: Settings) => void }) {
  const [offset, setOffset] = useState(String(settings.guidebookOffset))
  const [say, setSay] = useState('')
  const [error, setError] = useState('')
  const choose = useRef<HTMLButtonElement>(null)
  const path = settings.guidebookPath
  const good = /^\d{1,4}$/.test(offset.trim())

  const link = async () => {
    setSay(''); setError('')
    try {
      const next = await window.idfx.choosePdf()
      if (next) { onChange({ ...settings, guidebookPath: next }); setSay('PDF linked. Use the test button to check that pages line up.') }
    } catch { setError('The file window could not be opened. Try again.') }
  }
  const remove = () => {
    onChange({ ...settings, guidebookPath: undefined }); setError(''); setSay('Link removed. The file itself was not touched.')
    choose.current?.focus()
  }
  const test = async () => {
    setSay(''); setError('')
    const message = await window.idfx.openGuidebook(1).catch(() => 'The PDF could not be opened.')
    if (message) setError(message)
    else setSay('The PDF opened in its own window. If it is not showing printed page 1, change the number above and test again.')
  }

  return <section aria-labelledby="guidebook"><h2 id="guidebook">Your guidebook PDF</h2>
    <p>If you own The Codes Guidebook for Interiors as a PDF, link it here. Lessons can then open it at the right page. The file stays where it is. IDFX Coach remembers only its location and never copies it.</p>
    <p className="path">{path ? <><b>Linked file</b><br />{path}</> : 'No PDF is linked.'}</p>
    <p className="actions"><button ref={choose} onClick={() => void link()}>{path ? 'Change PDF' : 'Link a PDF'}</button>
      {path && <button onClick={remove}>Remove link</button>}</p>
    {path && <><p className="field"><label htmlFor="offset">PDF pages before printed page 1</label>
      <span className="actions"><input id="offset" className="offset" inputMode="numeric" autoComplete="off" value={offset} aria-invalid={!good} aria-describedby="offset-help"
        onChange={e => { setOffset(e.target.value); setSay(''); if (/^\d{1,4}$/.test(e.target.value.trim())) onChange({ ...settings, guidebookOffset: Number(e.target.value) }) }} />
        <button disabled={!good} onClick={() => void test()}>Test: open printed page 1</button></span></p>
      <p id="offset-help" className={good ? 'soft help' : 'bad help'}>{good ? 'Covers and contents pages come first in the PDF. With 34, printed page 1 is PDF page 35. That fits the 8th edition PDF this app was checked against.' : `Enter a whole number, such as 34. Until then, ${settings.guidebookOffset} is used.`}</p></>}
    <div className="said"><p role="status">{say}</p>
      {error && <p role="alert" className="bad">{error}</p>}</div>
  </section>
}
