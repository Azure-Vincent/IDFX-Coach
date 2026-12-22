import type { Question, QuestionEdit, QuestionReport } from './types'

export const REPORTS: [QuestionReport['kind'], string][] = [['answer', 'The answer looks wrong'], ['source', 'The source or code value looks wrong'], ['unclear', 'The wording is unclear'], ['other', 'Something else']]

export const editOf = (q: Question): QuestionEdit => ({
  stem: q.stem, explanation: q.explanation, checked: false,
  ...(q.options && { options: q.options.map(o => ({ ...o })), optionId: q.answer.optionId }),
  ...(q.type === 'fill_blank' && { value: q.answer.value })
})

/** What is wrong with an edit, or null when it can be saved. */
export function editError(q: Question, e: QuestionEdit): string | null {
  if (!e.stem?.trim()) return 'The question needs text.'
  if (!e.explanation?.trim()) return 'The explanation needs text.'
  if (q.type === 'multiple_choice') {
    if (e.options?.length !== q.options!.length || !q.options!.every((o, i) => e.options![i]!.id === o.id)) return 'The options do not match this question.'
    if (e.options.some(o => !o.text?.trim() || !o.rationale?.trim())) return 'Every option needs its text and its reason.'
    if (new Set(e.options.map(o => o.text.trim().toLowerCase())).size !== e.options.length) return 'Two options have the same text.'
    if (!e.options.some(o => o.id === e.optionId)) return 'Choose the right answer.'
  }
  if (q.type === 'fill_blank' && !Number.isFinite(e.value)) return 'The right answer must be a number.'
  return null
}

export interface Override { report?: QuestionReport; edit?: { base: number; n: number; data: QuestionEdit } }
/**
 * The question as the learner sees it. A reported question, or one edited without checking a source, is no longer verified, so it stays out of sessions.
 * An edit made to an older version of the question is ignored.
 */
export function applyOverride(q: Question, { report, edit }: Override = {}): Question {
  const e = edit?.base === q.revision ? edit : undefined
  return {
    ...q, ...(report && { report }),
    ...(e && {
      edited: true, revision: q.revision * 1000 + e.n, stem: e.data.stem, explanation: e.data.explanation,
      ...(q.options && { options: e.data.options }),
      answer: { ...q.answer, ...(q.options && { optionId: e.data.optionId }), ...(q.type === 'fill_blank' && { value: e.data.value }) }
    }),
    status: report || (e && !e.data.checked) ? 'needs_review' : e ? 'verified' : q.status
  }
}
