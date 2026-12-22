import { useRef, useState } from 'react'
import { localDay } from '../../core/dates'
import { isDate } from '../../core/plan'
import type { Settings } from '../../core/types'
import './schedule.css'

/** Asks for the test date and weekly hours. Either can be left empty. Used on Today and in Settings. */
export function ScheduleForm({ settings, onSettings }: { settings: Settings; onSettings: (s: Settings) => void }) {
  const [hours, setHours] = useState(settings.weeklyHours === undefined ? '' : String(settings.weeklyHours))
  const [error, setError] = useState<{ date?: string; hours?: string }>({})
  const [saved, setSaved] = useState('')
  const date = useRef<HTMLInputElement>(null), time = useRef<HTMLInputElement>(null)

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    // A half-typed date reads as empty, so ask the browser whether it is one.
    const day = date.current!.value, n = Number(hours)
    const wrong = {
      date: date.current!.validity.badInput || (day && !isDate(day)) ? 'Enter a full date, or leave it empty.' : day && day < localDay(new Date()) ? 'Enter a date that has not passed.' : undefined,
      hours: time.current!.validity.badInput || !(n >= 0 && n <= 60) ? 'Enter a number from 0 to 60.' : undefined
    }
    setError(wrong); setSaved('')
    if (wrong.date) return date.current!.focus()
    if (wrong.hours) return time.current!.focus()
    onSettings({ ...settings, testDate: day || undefined, weeklyHours: n || undefined })
    setSaved(!day && !n ? 'Cleared. Add a date and hours to get a weekly plan.' : !day ? 'Saved. Add a test date to get a weekly plan.' : !n ? 'Saved. Add weekly hours to get a weekly plan.' : 'Saved.')
  }
  const field = (id: 'date' | 'hours') => ({ 'aria-invalid': !!error[id], 'aria-describedby': error[id] ? `schedule-${id}-error` : undefined, onInput: () => setSaved('') })
  return (
    <form className="schedule" onSubmit={save} noValidate>
      <div><label htmlFor="schedule-date">Test date</label>
        <input ref={date} id="schedule-date" type="date" defaultValue={settings.testDate} {...field('date')} /></div>
      <div><label htmlFor="schedule-hours">Study hours per week</label>
        <input ref={time} id="schedule-hours" type="number" min={0} max={60} step="any" inputMode="decimal" value={hours} onChange={e => setHours(e.target.value)} {...field('hours')} /></div>
      <button>Save schedule</button>
      {/* One line is kept for these, so nothing below the form moves */}
      <div className="messages">
        {error.date && <p className="bad" id="schedule-date-error">{error.date}</p>}
        {error.hours && <p className="bad" id="schedule-hours-error">{error.hours}</p>}
        <p role="status" className="soft">{saved}</p>
      </div>
    </form>
  )
}
