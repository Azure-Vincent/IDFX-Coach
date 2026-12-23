# IDFX Coach

An offline Windows 10/11 study app for the NCIDQ Interior Design Fundamentals Exam (IDFX). No account, no telemetry, no network access.

**Status: stage 5 of 6.** Stage 6 (final tests of scoring, timing, weighting and scheduling, backup, and the finished installer) is not started. Mock exams, Code Lab, Plan Reading and Code Lookup work. Seventy short lessons (52 passed review, 17 were released after corrections, 1 is held), a 30-question diagnostic, practice, weak spots, flashcards, the mistake log, and the Today dashboard and weekly plan work. Practice uses only questions checked against a named source. Mock questions appear first in a mock exam. One that you miss can come back in Mistakes. The 38 stage 2 samples were never verified, so the app no longer shows them.

Not affiliated with CIDQ. No question here is, or claims to be, a real exam item.

## Install and test

1. On GitHub, open **Actions**, then the latest **Windows build** run.
2. Under **Artifacts**, download **IDFX-Coach-Windows** and unzip it.
3. Run `IDFX-Coach-Setup-0.8.0.exe`. It installs for your Windows user only.

The installer is not code-signed, so Windows SmartScreen shows a warning. Choose **More info**, then **Run anyway**, only if you downloaded it from this repository.

Your progress is stored in `%APPDATA%\IDFX Coach\progress.db`. Uninstalling the app keeps that file.

## Mock exams

There are enough questions for three exams without a repeat. Each has 115 questions, 100 of them scored in the exact blueprint shares, and 3 hours. You see no answers until the end. A break locks every question that you have opened and the clock keeps running, which follows CIDQ's published rules. Leaving the exam stops the clock, unlike the real one, so the result says how often you left. Closing the app counts as leaving. If the app or the computer crashes, you continue where you were.

The result is a share of right answers. It is not a scaled score and not a prediction. The real exam supplies some code text on screen; this app does not do that yet.

**Which walls come out?** on the Practice screen trains one skill: reading a floor plan to find the walls to remove. Every plan is original.

## Code Lab, Code Lookup and Plan Reading

**Code Lab** trains five skills: classify an occupancy, find an occupant load, size doors and stairs, check a clearance, and choose a finish class. Change the numbers yourself or ask for new ones. After you check your answer, it shows every step with its code section. A skill opens only when all its values are confirmed in the edition the exam uses. Each one covers the common case and says what it leaves out. It is for study, not for a real project.

**Code Lookup** gives a design situation and a clock. You choose the code, chapter and section from the contents list that CIDQ publishes for the exam. A button opens ICC's free viewer in your browser. No code text is in the app.

**Plan Reading** has 51 questions on plans, symbols, scales, matrices and diagrams. They count toward your topics like other practice questions. Code Lab and Code Lookup keep their own results and do not change your readiness.

## Report or edit a question

After you answer, choose **Report a problem** or **Edit question** below the sources. A reported question stays out of your sessions until you clear the report at the foot of the Practice screen. An edited question returns only if you confirm that you checked it against its source, and you can restore the original at any time. Both stay on your computer. If a new version of the app changes a question, the new text replaces your edit.

## Develop

Needs Node.js 22 or later.

| Command | What it does |
|---|---|
| `npm ci` | Install the tools |
| `npm run dev` | Run the app with live reload |
| `npm run check:content` | Validate questions, scenarios and drawings |
| `npm test` | Scoring, session and database tests |
| `npm run build` then `npm run test:app` | Drive the real app: 40 questions by keyboard, report and edit, crash and resume, accessibility, offline |
| `npm run build` then `npm run test:study` | Drive the study features: schedule, diagnostic, lesson and check, mistake log, flashcards, weak spots, restart |
| `npm run build` then `npm run test:tour` | Open all nine-part lessons and try every glossary word, picture, button and link |
| `npm run build` then `npm run test:lessons` | Nine-part lesson: glossary words, simpler text, hints, flag, quick check, later check on another day |
| `npm run build` then `npm run test:mock` | Sit a mock exam: all question types, flags, calculator, crash, break, leaving, results, time running out |
| `npm run build` then `npm run test:code` | Code Lab right and wrong, a timed Code Lookup round, publisher links, Plan Reading, crash and resume |
| `npm run build` then `npm run test:faults` | Locked progress file, midnight, stray keys, focus |
| `npm run dist:win` | Build the Windows installer (run on Windows) |

## Where things are

- `config/exam.json`: exam format, blueprint weights and tasks
- `content/`: questions, scenarios and drawings, separate from app code
- `content/mock-clashes.json`: groups of questions that must not share a mock exam, because one helps to answer another
- `content/code-lab.json`: every code value that Code Lab uses, with where it was confirmed; `content/occupancy-cases.json`: its building uses
- `content/lookup/`: Code Lookup tasks; `content/code-outline.json`: the chapters and sections on CIDQ's list, with links to ICC's viewer
- `schemas/`: the rules content must pass
- `src/core`: scoring and session logic; `src/main`: database and window; `src/renderer`: screens
- `docs/stage-1/`: [source report](docs/stage-1/source-report.md), [architecture](docs/stage-1/architecture.md), wireframes

The study books are never stored here. PDFs and extracted text are blocked by `.gitignore`, and the build fails if one reaches the package.
