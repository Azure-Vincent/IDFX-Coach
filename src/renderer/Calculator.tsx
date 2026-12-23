import { useEffect, useRef, useState } from 'react'
import { cleared, press } from '../core/calculator'

const KEYS: [string, string, string?][] = [['7', '7'], ['8', '8'], ['9', '9'], ['/', '÷', 'divide'], ['4', '4'], ['5', '5'], ['6', '6'], ['*', '×', 'times'],
  ['1', '1'], ['2', '2'], ['3', '3'], ['-', '−', 'minus'], ['0', '0'], ['.', '.', 'point'], ['=', '=', 'equals'], ['+', '+', 'plus']]

/** Stays open beside the question. It takes keys only while the focus is inside it. */
export function Calculator({ onClose }: { onClose: () => void }) {
  const [c, set] = useState(cleared), box = useRef<HTMLDivElement>(null)
  useEffect(() => box.current?.focus(), [])
  const key = (e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    if (e.key === 'Escape') { e.preventDefault(); return onClose() }
    if (e.key === 'Enter' && e.target !== box.current) return    // the focused button acts
    const next = press(c, e.key)
    if (next !== c || e.key === 'Backspace' || e.key === '/') { e.preventDefault(); set(next) }
  }
  return <div className="calculator" role="dialog" aria-label="Calculator" tabIndex={-1} ref={box} onKeyDown={key}>
    <output aria-live="polite">{c.shown}</output>
    <div className="keys">
      <button type="button" className="wide" onClick={() => set(cleared)}>Clear</button><button type="button" className="wide" onClick={() => set(press(c, 'Backspace'))}>Delete</button>
      {KEYS.map(([k, label, name]) => <button key={k} type="button" aria-label={name} aria-pressed={'+-*/'.includes(k) ? c.op === k : undefined} onClick={() => set(press(c, k))}>{label}</button>)}
    </div>
    <button type="button" className="quiet" onClick={onClose}>Close calculator</button>
  </div>
}
