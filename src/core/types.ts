export type AreaId = 'EC' | 'PD' | 'PR' | 'SP' | 'FF' | 'SC'
export type QuestionType = 'multiple_choice' | 'drag_place' | 'hot_spot' | 'fill_blank'
export type Confidence = 'guess' | 'fairly' | 'certain'

export interface Target { id: string; label: string; rationale: string; shape: { x: number; y: number; w: number; h: number } }
export interface Exhibit { file: string; alt: string; width: number; height: number; targets?: Target[]; tokens?: { id: string; label: string }[] }
export interface Source { id: 'CG' | 'PPI' | 'IBC' | 'WEB'; title: string; page?: string; edition?: string; url?: string; openedOn?: string }
export interface CodeRef { code: string; edition: string; section: string; statement: string; confirmedIn?: string; confirmedOn?: string }

/** wall_removal is on the Practice screen. The read_ topics make up Plan Reading. */
export type Topic = 'wall_removal' | ReadingTopic
export type ReadingTopic = 'read_plans' | 'read_symbols' | 'read_scales' | 'read_matrices' | 'read_diagrams'

export interface Question {
  id: string; revision: number; area: AreaId; task: string; type: QuestionType; vignetteId?: string
  difficulty: 1 | 2 | 3; skill: 'recall' | 'apply' | 'judge'
  /** later_check: kept for a lesson's check on a later day, and shown nowhere before it */
  pool: 'practice' | 'lesson_check' | 'later_check' | 'diagnostic' | 'mock'
  /** A theme that runs across tasks and can be practiced alone */
  topic?: Topic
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
/** practice: filtered. weak: adaptive. mistakes: due re-tests. lesson: a lesson's three checks. diagnostic: 30 questions in exam proportion. reading: Plan Reading. */
export type Mode = 'practice' | 'weak' | 'mistakes' | 'lesson' | 'diagnostic' | 'reading'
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
  /** Code Lab problems and Code Lookup tasks, oldest first. They never count toward mastery, which rests on verified questions. */
  drills: Drill[]
}
/** One checked Code Lab problem (`item` is the skill) or Code Lookup task (`item` is its id) */
export interface Drill { kind: 'lab' | 'lookup'; item: string; correct: boolean; seconds: number; at: string; day: string }

export type LabSkillId = 'occupancy' | 'load' | 'egress' | 'clearance' | 'finish'
/** content/code-lab.json: every code value that Code Lab uses, with where each was confirmed */
export interface LabData {
  refs: Record<string, CodeRef>
  skills: { id: LabSkillId; title: string; lesson: string; refs: string[] }[]
  uses: { id: string; label: string; factor: number; basis: 'net' | 'gross'; min: number; max: number }[]
  egress: { oneExitMax: Record<string, number>; twoExitsMax: number; threeExitsMax: number; mainExitAbove: number; perPerson: Record<'stair' | 'door', { usual: number; reduced: number }>; least: Record<'stair' | 'door', number> }
  clearance: { turning: { new: number; old: number }; floor: { new: number; old: number }; corridor: { usual: number; few: number; fewBelow: number; school: number; schoolFrom: number }; apart: { usual: number; sprinklers: number }; ceiling: { usual: number; service: number } }
  finish: { groups: { id: string; label: string; sprinklers: FinishClass[]; none: FinishClass[]; note?: string }[]; flameMax: Record<FinishClass, number>; smokeMax: number }
}
export type FinishClass = 'A' | 'B' | 'C'
/** A use with a number in it. The number can change the group. */
export interface OccupancyCase { id: string; revision: number; text: string; number: { label: string; min: number; max: number }; bands: { upTo?: number; group: string; steps: string[]; codeRefs: CodeRef[] }[]; sources: Source[]; status: Question['status'] }

export type BookId = 'IBC' | 'IRC' | 'IPC' | 'A117.1'
/** content/code-outline.json: the chapters and sections that CIDQ lists for the exam */
export interface CodeBook { id: BookId; name: string; edition: string; url: string; chapters: { id: string; title: string; url?: string; sections: { id: string; title: string }[] }[] }
export interface LookupTask { id: string; revision: number; prompt: string; book: BookId; section: string; why: string; words: string[]; near: { book: BookId; section: string; why: string }[]; sources: Source[]; status: Question['status'] }
export interface Bootstrap { exam: ExamConfig; questions: Question[]; vignettes: Vignette[]; lessons: Lesson[]; glossary: GlossaryTerm[]; flashcards: Flashcard[]; exhibits: Record<string, string>; settings: Settings; sessions: Partial<Record<Mode, PracticeSession>>; history: History; /** The open mock exam */ mock?: MockExam; /** Mock questions that give each other away, so they never share an exam */ clashes: string[][]; lab: LabData; cases: OccupancyCase[]; books: CodeBook[]; lookups: LookupTask[]; version: string; /** Something the learner should know about the progress file, said once */ notice?: string }
/** What a backup holds */
export interface BackupInfo { answers: number; mocks: number; cards: number; lessons: number; /** The last day with an answer or a card */ lastDay?: string }
export interface OwnBackup { name: string; kind: 'auto' | 'before'; day: string; /** Local time, for a copy from before a restore */ time?: string }
export interface Filters { areas: AreaId[]; types: (QuestionType | 'vignette')[]; difficulty: number[]; count: number }

export interface Api {
  bootstrap(): Promise<Bootstrap>
  saveSession(mode: Mode, s: PracticeSession | null): Promise<void>
  submit(s: PracticeSession): Promise<History>
  saveMock(e: MockExam): Promise<void>
  /** Grades and records an exam. Doing it twice records it once. */
  finishMock(e: MockExam): Promise<History>
  /** Records one checked Code Lab problem or Code Lookup task */
  saveDrill(d: Pick<Drill, 'kind' | 'item' | 'correct' | 'seconds'>): Promise<History>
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
  /** Asks where to save, then writes a backup. Resolves to its path, or null if cancelled. */
  saveBackup(): Promise<string | null>
  /** The copies the app made by itself, newest first */
  ownBackups(): Promise<OwnBackup[]>
  /** Reads one of the app's own copies, or a file the learner chooses, and holds it ready. Resolves to an error message, or null if cancelled. */
  readBackup(name?: string): Promise<{ from: string; info: BackupInfo; now: BackupInfo } | string | null>
  /** Replaces all progress with the backup that was read last, and loads the app again */
  restoreBackup(): Promise<void>
  openSource(url: string): Promise<void>
}
