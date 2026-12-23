/** A plain four-function calculator that works each step as it comes, as a pocket calculator does. */
export interface Calc { shown: string; stored: number | null; op: string | null; fresh: boolean }
export const cleared: Calc = { shown: '0', stored: null, op: null, fresh: true }
const DIGITS = 12
const work = (a: number, op: string, b: number) => op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : a / b
const text = (n: number) => !Number.isFinite(n) ? 'Error' : Math.abs(n) >= 1e12 ? n.toExponential(6) : String(Number(n.toPrecision(DIGITS)))

/** Keys: 0 to 9, a point, + - * /, = or Enter, Backspace, and c or Delete to clear. Anything else changes nothing. */
export function press(c: Calc, key: string): Calc {
  if (key === 'c' || key === 'C' || key === 'Delete') return cleared
  if (c.shown === 'Error') return /^[\d.]$/.test(key) ? press(cleared, key) : c
  if (/^\d$/.test(key)) return c.fresh ? { ...c, shown: key, fresh: false } : c.shown.replace(/\D/g, '').length >= DIGITS ? c : { ...c, shown: c.shown === '0' ? key : c.shown + key }
  if (key === '.') return c.fresh ? { ...c, shown: '0.', fresh: false } : c.shown.includes('.') ? c : { ...c, shown: c.shown + '.' }
  if (key === 'Backspace') return c.fresh ? c : { ...c, shown: c.shown.length > 1 ? c.shown.slice(0, -1) : '0' }
  const equals = key === '=' || key === 'Enter'
  if (!equals && !/^[+\-*/]$/.test(key)) return c
  // Choosing another sign right after a sign only changes the sign.
  const pending = c.op && c.stored !== null && !c.fresh
  const value = pending ? work(c.stored!, c.op!, Number(c.shown)) : Number(c.shown)
  const shown = text(value)
  if (shown === 'Error') return { ...cleared, shown }
  return equals ? { shown, stored: null, op: null, fresh: true } : { shown, stored: Number(shown), op: key, fresh: true }
}
