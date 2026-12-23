export type AreaId = 'EC' | 'PD' | 'PR' | 'SP' | 'FF' | 'SC'
export type QuestionType = 'multiple_choice' | 'drag_place' | 'hot_spot' | 'fill_blank'
export type Confidence = 'guess' | 'fairly' | 'certain'

export interface Target { id: string; label: string; rationale: string; shape: { x: number; y: number; w: number; h: number } }
export interface Exhibit { file: string; alt: string; width: number; height: number; targets?: Target[]; tokens?: { id: string; label: string }[] }
export interface Source { id: 'CG' | 'PPI' | 'IBC' | 'WEB'; title: string; page?: string; edition?: string; url?: string; openedOn?: string }
export interface CodeRef { code: string; edition: string; section: string; statement: string; confirmedIn?: string; confirmedOn?: string }

export interface Question {
  id: string; revision: number; area: AreaId; task: string; type: QuestionType; vignetteId?: string
  difficulty: 1 | 2 | 3; skill: 'recall' | 'apply' | 'judge'
  /** later_check: kept for a lesson's check on a later day, and shown nowhere before it */
  pool: 'practice' | 'lesson_check' | 'later_check' | 'diagnostic' | 'mock'
  /** A theme that runs across tasks and can be practiced alone */
  topic?: 'wall_removal'
  stem: string; exhibit?: Exhibit
  options?: { id: string; text: string; rationale: string }[]
  answer: { optionId?: string; targetId?: string; value?: number; unit?: string; tolerance?: number; rounding?: string; placements?: Record<string, string> }
  explanation: string; steps?: string[]
  usesCodeValue: boolean; codeRefs?: CodeRef[]; sources: Source[]
  status: 'needs_review' | 'verified' | 'retired'
  /** Set by the app, never in the content files: the learner's own open report, and whether their edit is in place */
  report?: QuestionReport; edited?: boolean
}
export interface QuestionReport { kind: 'answer' | 'source' | 'unclear' | 'other'; note: string; at: string }
/** The learner's own version of a question. `checked`: they confirmed it against its source. */
export interface QuestionEdit { stem: string; explanation: string; options?: { id: string; text: string; rationale: string }[]; optionId?: string; value?: number; checked: boolean }
export interface Vignette { id: string; title: string; scenario: string[]; exhibit?: Exhibit }

/** What the learner entered. Only the field for the question's type is used. */
export interface Response { optionId?: string; targetId?: string; text?: string; placements?: Record<string, string> }

export interface SessionItem { questionId: string; revision: number; optionOrder?: string[]; response: Response; confidence?: Confidence; seconds: number; correct?: boolean }
/** practice: filtered. weak: adaptive. mistakes: due re-tests. lesson: a lesson's three checks. diagnostic: 30 questions in exam proportion. */
export type Mode = 'practice' | 'weak' | 'mistakes' | 'lesson' | 'diagnostic'
export interface PracticeSession { id: string; mode: Mode; lessonId?: string; startedAt: string; index: number; items: SessionItem[] }

/** One question of a mock exam. After a break, viewed ones are locked. `answered` and `correct` are set at the end. */
export interface MockItem extends Omit<SessionItem, 'confidence'> { scored: boolean; viewed?: boolean; flagged?: boolean; locked?: boolean; answered?: boolean }
export interface MockExam {
  id: string; startedAt: string; finishedAt?: string; minutes: number; secondsLeft: number
  /** The open question. items.length is the overview. */
  index: number; items: MockItem[]
  onBreak?: boolean; breaks: number
  /** Times the learner left, which stopped the clock */
  leaves: number
  /** Questions that an earlier exam had shown */
  repeated: number
}

export interface ExamConfig { items: { total: number }; minutes: number; areas: { id: AreaId; name: string; weight: number; tasks: { id: string; name: string }[] }[] }
export interface Settings {
  theme: 'system' | 'light' | 'dark'; textScale: number
  /** Leaves the running clock out of practice. Time is recorded either way. */
  hideTimer?: boolean
  /** Local date, YYYY-MM-DD */
  testDate?: string; weeklyHours?: number
  /** Path to the learner's own guidebook PDF, and how many PDF pages come before printed page 1 */
  guidebookPath?: string; guidebookOffset: number
}

interface LessonBase {
  id: string; revision: number; area: AreaId; task: string; title: string; minutes: number
  editionNote?: string; checkQuestionIds: string[]; codeRefs?: CodeRef[]; sources: Source[]; status: Question['status']
}
/** The first kind of lesson: one for each task. */
export interface ClassicLesson extends LessonBase {
  body: { heading: string; markdown: string }[]; keyTerms: { term: string; meaning: string }[]
  workedExample: { situation: string; steps: string[]; result: string }
  commonTrap: string; diagram?: Exhibit
}
export interface ReasonedExample { situation: string; steps: { do: string; why: string }[]; result: string }
/** One main idea in nine parts, as set out in docs/lessons/style-guide.md. */
export interface GuidedLesson extends LessonBase {
  review?: { round: number; note: string }
  why: string; bigIdea: string; newTerms: string[]; prerequisites: { lessonId: string; reason: string }[]
  explain: { heading: string; markdown: string }[]; picture?: { exhibit: Exhibit; caption: string }
  example: ReasonedExample; tryIt: { problem: string; hints: string[]; solution: string[]; answer: string }
  exam: { tested: string; clues: string[]; trap: string; memorize: string; lookUp: string }
  takeaways: string[]; simpler: string; another: ReasonedExample; laterCheckIds: string[]
}
export type Lesson = ClassicLesson | GuidedLesson
export const isGuided = (l: Lesson): l is GuidedLesson => 'bigIdea' in l
export interface GlossaryTerm { id: string; term: string; meaning: string; contrast?: string; sources: Source[]; status: 'needs_review' | 'verified' }
export interface Flashcard { id: string; revision: number; area: AreaId; task: string; front: string; back: string; sources: Source[]; status: Question['status'] }

export type Cause = 'concept' | 'misread' | 'calculation' | 'lookup' | 'time'
/** One graded answer. `day` is the learner's local date. */
export interface Attempt { questionId: string; area: AreaId; mode: Mode | 'mock'; correct: boolean; /** Not asked in a mock exam */ confidence?: Confidence; seconds: number; at: string; day: string }
export type Rating = 'again' | 'hard' | 'good' | 'easy'
/** The FSRS state of one card, with dates as ISO strings. `state` is opaque to everything except core/cards.ts. */
export interface CardState { cardId: string; due: string; state: string; reviews: number; lapses: number }
export interface LessonProgress { lessonId: string; revision: number; readAt?: string }
/** Everything the learner has done. The renderer derives all figures from this with pure functions in src/core. */
export interface History {
  attempts: Attempt[]
  /** The learner's own reason for a miss, by question */
  causes: Record<string, Cause>
  cards: Record<string, CardState>; cardReviews: { cardId: string; rating: Rating; at: string; day: string }[]
  lessons: Record<string, LessonProgress>
  /** When the learner said a lesson is still confusing, by lesson */
  confused: Record<string, string>
  /** Finished mock exams, oldest first */
  mocks: MockExam[]
}
export interface Bootstrap { exam: ExamConfig; questions: Question[]; vignettes: Vignette[]; lessons: Lesson[]; glossary: GlossaryTerm[]; flashcards: Flashcard[]; exhibits: Record<string, string>; settings: Settings; sessions: Partial<Record<Mode, PracticeSession>>; history: History; /** The open mock exam */ mock?: MockExam; /** Mock questions that give each other away, so they never share an exam */ clashes: string[][]; version: string }
export interface Filters { areas: AreaId[]; types: (QuestionType | 'vignette')[]; difficulty: number[]; count: number }

export interface Api {
  bootstrap(): Promise<Bootstrap>
  saveSession(mode: Mode, s: PracticeSession | null): Promise<void>
  submit(s: PracticeSession): Promise<History>
  saveMock(e: MockExam): Promise<void>
  /** Grades and records an exam. Doing it twice records it once. */
  finishMock(e: MockExam): Promise<History>
  setCause(questionId: string, cause: Cause | null): Promise<History>
  reviewCard(card: CardState, rating: Rating): Promise<History>
  markLessonRead(lessonId: string, revision: number, read: boolean): Promise<History>
  /** Flags a lesson as still confusing, or clears the flag */
  flagLesson(lessonId: string, on: boolean): Promise<History>
  /** Records or clears (null) a problem report, and returns the question as it now stands. */
  reportQuestion(questionId: string, report: Pick<QuestionReport, 'kind' | 'note'> | null): Promise<Question>
  /** Saves the learner's own version, or restores the original (null), and returns the question as it now stands. */
  editQuestion(questionId: string, edit: QuestionEdit | null): Promise<Question>
  /** Asks for the learner's own PDF. Resolves to its path, or null if cancelled. */
  choosePdf(): Promise<string | null>
  /** Opens the learner's guidebook PDF at a printed page. Resolves to an error message, or null when opened. */
  openGuidebook(printedPage: number): Promise<string | null>
  saveSettings(s: Settings): Promise<void>
  openSource(url: string): Promise<void>
}
