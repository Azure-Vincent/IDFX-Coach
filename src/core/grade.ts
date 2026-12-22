import type { Question, Response } from './types'

/** Reads "1,250", "1250.5" or ".5". Returns null for anything that is not one plain number. */
export function parseNumber(text: string | undefined): number | null {
  const t = (text ?? '').trim()
  if (!/^[+-]?(\d{1,3}(,\d{3})+|\d+)?(\.\d+)?$/.test(t) || !/\d/.test(t)) return null
  return Number(t.replaceAll(',', ''))
}

export function isAnswered(q: Question, r: Response): boolean {
  switch (q.type) {
    case 'multiple_choice': return !!r.optionId
    case 'hot_spot': return !!r.targetId
    case 'fill_blank': return parseNumber(r.text) !== null
    case 'drag_place': return Object.keys(q.answer.placements ?? {}).every(t => r.placements?.[t])
  }
}

/** Placement questions need every item right, with no partial credit. */
export function grade(q: Question, r: Response): boolean {
  switch (q.type) {
    case 'multiple_choice': return r.optionId === q.answer.optionId
    case 'hot_spot': return r.targetId === q.answer.targetId
    case 'fill_blank': {
      const n = parseNumber(r.text)
      return n !== null && Math.abs(n - q.answer.value!) <= (q.answer.tolerance ?? 0) + 1e-9
    }
    case 'drag_place': return Object.entries(q.answer.placements ?? {}).every(([token, target]) => r.placements?.[token] === target)
  }
}

/** Puts a token on a target. A target holds one token, so any earlier occupant goes back to the tray. */
export function place(current: Record<string, string>, token: string, target: string | null): Record<string, string> {
  const next = Object.fromEntries(Object.entries(current).filter(([t, at]) => t !== token && at !== target))
  if (target) next[token] = target
  return next
}
