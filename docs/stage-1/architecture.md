# Stage 1: architecture and data

## Shape of the app

| Part | Choice | Why |
|---|---|---|
| Shell | Electron, one window, installed per user | No administrator rights needed |
| Interface | React and TypeScript, built with Vite | As requested |
| Storage | SQLite through Electron's built-in `node:sqlite`, with `better-sqlite3` as fallback | Avoids a compiled add-on in the installer. To be proven first in stage 2 |
| Content | JSON files and SVG exhibits, checked against `schemas/` | Lessons and questions change without touching app code |
| Spaced repetition | FSRS through `ts-fsrs` (MIT licence) | Handles missed days better than SM-2 |
| Installer | electron-builder, NSIS | Standard Windows setup and uninstall |

The interface has no direct file or database access; it calls a short list of named functions in the main process. All network requests are blocked. The only outside action is opening a link, such as ICC's viewer, in your normal browser when you click it.

## Folders

```
config/exam.json     the exam: weights, times, codes, tasks (the one file to edit)
schemas/             rules every question and lesson must pass
content/             lessons/, questions/, flashcards/, exhibits/   (stages 2-4)
src/main/            database, backup, PDF opening
src/core/            scoring, scheduling, mock assembly, Code Lab maths; no interface code, fully tested
src/renderer/        screens
```

Your PDFs, and any text taken from them, are blocked by `.gitignore`. A build check will also fail if a PDF reaches the installer.

## Question rules enforced by the schema

- A question cannot be `verified` without a named source, the date it was opened, and an independent re-solve.
- A question using a code value also needs the code, edition, section, and where the value was confirmed.
- Only `verified` questions reach quizzes and mocks.
- Every option needs its own rationale. Fill-in answers need a unit, a rounding instruction and a tolerance.
- Hot spots and drag targets need text labels, which is what makes them work by keyboard.

A second check, in stage 2, will look at the whole bank: weights, answer position balance, longest-answer bias, "all of the above", and links to missing exhibits.

## Your data

One SQLite file in your Windows user profile, separate from content so updates never erase progress.

| Table | Holds |
|---|---|
| `settings` | test date, weekly hours, theme, text size, PDF location |
| `attempts` | every answer: question, revision, response, correct, confidence, seconds, mode, date |
| `mistakes` | cause (concept gap, misread, calculation, code lookup, time) and the days you later got it right |
| `drills` | each checked Code Lab problem and Code Lookup task: what it was, right or wrong, and the time taken |
| `cards` | FSRS state for each flashcard |
| `lesson_progress` | position, completion, check results |
| `mocks` | one row for each mock exam, saved on every action: order, answers, flags, time left, locked items |
| `plan` | weekly tasks and reading pages |
| `content_edits`, `problem_reports` | your corrections, kept apart from the originals |

Editing a verified question returns it to `needs_review`. Backup writes one file that can be restored on another PC.

## Key calculations

- **Priority** = area weight x (1 - mastery) x time since practice, with an extra push for confident mistakes. This drives "Study this next".
- **Mastery** counts recent answers more, and harder questions more. Below 10 answers in an area, it shows "not enough data".
- **Readiness** is a range with its basis, for example "62-74% correct on 180 unseen questions". It never becomes a predicted scaled score, because CIDQ's conversion is not published.
- **Mock weighting**: the 100 scored items follow the weights exactly (14/15/16/19/16/20). The 15 unscored items are then drawn from the rest. The app makes many random drafts and keeps one where no question gives away another (`content/mock-clashes.json`).
- **Code Lab** (`src/core/lab.ts`): each skill turns a set of numbers into a problem, its answers and its steps. The values come from `content/code-lab.json`, and a skill stays locked while one of them is unconfirmed. Results go to the `drills` table and never change mastery.
- **Code Lookup** (`src/core/lookup.ts`): a round of 8 takes missed tasks first, then new ones, then the oldest. Results also go to `drills`.
- **Plan Reading** (`src/core/topics.ts`): ordinary practice questions with a `read_` topic, in their own session.

| Questions | EC | PD | PR | SP | FF | SC | Total |
|---|---|---|---|---|---|---|---|
| Reserved for three mocks | 48 | 52 | 55 | 75 | 55 | 69 | 354 |
| Practice only | 16 | 17 | 19 | 34 | 18 | 23 | 127 |

## Known risks

- **Windows testing.** I work on Linux. I can test the interface and logic here, but the installer needs a Windows build machine (GitHub Actions can do this) and a final check on your PC.
- **Unsigned installer.** Windows SmartScreen will warn on first run. Removing the warning needs a paid signing certificate.
