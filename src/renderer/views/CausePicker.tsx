import { useState } from 'react'
import { CAUSES } from '../../core/mistakes'
import type { Cause, History } from '../../core/types'
import '../feedback.css'

/** Asks why a question was missed. The answer can be changed later on the Mistakes screen. */
export function CausePicker({ questionId, history, onHistory }: { questionId: string; history: History; onHistory: (h: History) => void }) {
  const [error, setError] = useState(false)
  const pick = (cause: Cause) => window.idfx.setCause(questionId, cause).then(h => { setError(false); onHistory(h) }, () => setError(true))
  return <fieldset className="chips cause"><legend>Why did you miss it?</legend>
    <p className="soft">Optional. This question is now in your mistakes log.</p>
    {CAUSES.map(([id, label]) => <label key={id}><input type="radio" name={`cause-${questionId}`} checked={history.causes[questionId] === id} onChange={() => void pick(id)} />{label}</label>)}
    {/* The space is always there, so a failed save moves nothing. */}
    <div className="cause-error">{error && <p role="alert" className="bad">The cause was not saved. Choose it again in a moment.</p>}</div>
  </fieldset>
}
