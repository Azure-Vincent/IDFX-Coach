import type { Bootstrap, History, Mode, PracticeSession, Question, Settings } from '../core/types'

export type ViewId = 'today' | 'lessons' | 'practice' | 'weak' | 'cards' | 'mistakes' | 'settings'
/** Every screen gets these. Screens derive what they show from `data` with functions in src/core. */
export interface ViewProps {
  data: Bootstrap
  /** Opens a screen. `param` is a lesson id for lessons, or a task id for weak. */
  go: (view: ViewId, param?: string) => void
  param?: string
  /** Saves the session in its mode's slot and opens it. It replaces any open session of the same mode. */
  start: (s: PracticeSession) => void
  resume: (mode: Mode) => void
  /** Pass the History that every window.idfx write returns. */
  onHistory: (h: History) => void
  /** Pass the Question that a report or an edit returns. */
  onQuestion: (q: Question) => void
  onSettings: (s: Settings) => void
}
export const AREA_ORDER = ['EC', 'PD', 'PR', 'SP', 'FF', 'SC'] as const
export { pageLabel } from '../core/sources'
