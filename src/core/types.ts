export type AreaId = 'EC' | 'PD' | 'PR' | 'SP' | 'FF' | 'SC'
export type QuestionType = 'multiple_choice' | 'drag_place' | 'hot_spot' | 'fill_blank'
export type Confidence = 'guess' | 'fairly' | 'certain'

export interface Target { id: string; label: string; rationale: string; shape: { x: number; y: number; w: number; h: number } }
export interface Exhibit { file: string; alt: string; width: number; height: number; targets?: Target[]; tokens?: { id: string; label: string }[] }
export interface Source { id: 'CG' | 'PPI' | 'WEB'; title: string; page?: string; edition?: string; url?: string; openedOn?: string }
export interface CodeRef { code: string; edition: string; section: string; statement: string; confirmedIn?: string; confirmedOn?: string }

export interface Question {
  id: string; revision: number; area: AreaId; task: string; type: QuestionType; vignetteId?: string
  difficulty: 1 | 2 | 3; skill: 'recall' | 'apply' | 'judge'
  pool: 'practice' | 'lesson_check' | 'diagnostic' | 'mock'
  stem: string; exhibit?: Exhibit
  options?: { id: string; text: string; rationale: string }[]
  answer: { optionId?: string; targetId?: string; value?: number; unit?: string; tolerance?: number; rounding?: string; placements?: Record<string, string> }
  explanation: string; steps?: string[]
  usesCodeValue: boolean; codeRefs?: CodeRef[]; sources: Source[]
  status: 'needs_review' | 'verified' | 'retired'
}
export interface Vignette { id: string; title: string; scenario: string[]; exhibit?: Exhibit }

/** What the learner entered. Only the field for the question's type is used. */
export interface Response { optionId?: string; targetId?: string; text?: string; placements?: Record<string, string> }

export interface SessionItem { questionId: string; revision: number; optionOrder?: string[]; response: Response; confidence?: Confidence; seconds: number; correct?: boolean }
export interface PracticeSession { id: string; mode: 'practice' | 'samples'; startedAt: string; index: number; items: SessionItem[] }

export interface ExamConfig { items: { total: number }; minutes: number; areas: { id: AreaId; name: string; weight: number; tasks: { id: string; name: string }[] }[] }
export interface Settings { theme: 'system' | 'light' | 'dark'; textScale: number }
export interface AreaProgress { area: AreaId; answered: number; correct: number }
export interface Progress { total: number; correct: number; sampleTotal: number; days: number; areas: AreaProgress[]; recent: { questionId: string; correct: boolean; confidence: Confidence; at: string; mode: string }[] }
export interface Bootstrap { exam: ExamConfig; questions: Question[]; vignettes: Vignette[]; exhibits: Record<string, string>; settings: Settings; session: PracticeSession | null; progress: Progress; version: string }
export interface Filters { areas: AreaId[]; types: (QuestionType | 'vignette')[]; difficulty: number[]; count: number }

export interface Api {
  bootstrap(): Promise<Bootstrap>
  saveSession(s: PracticeSession | null): Promise<void>
  submit(s: PracticeSession): Promise<Progress>
  saveSettings(s: Settings): Promise<void>
  openSource(url: string): Promise<void>
}
