# IDFX Coach

An offline Windows 10/11 study app for the NCIDQ Interior Design Fundamentals Exam (IDFX). No account, no telemetry, no network access.

**Status: stage 4 of 6.** Sixty-nine short lessons (51 passed review, 18 corrected and held), a 30-question diagnostic, practice, weak spots, flashcards, the mistake log, and the Today dashboard and weekly plan work. Practice uses only questions checked against a named source. The questions for mock exams are written but kept apart until mock exams arrive in stage 5, along with the code tools. The 38 stage 2 samples were never verified, so the app no longer shows them.

Not affiliated with CIDQ. No question here is, or claims to be, a real exam item.

## Install and test

1. On GitHub, open **Actions**, then the latest **Windows build** run.
2. Under **Artifacts**, download **IDFX-Coach-Windows** and unzip it.
3. Run `IDFX-Coach-Setup-0.6.0.exe`. It installs for your Windows user only.

The installer is not code-signed, so Windows SmartScreen shows a warning. Choose **More info**, then **Run anyway**, only if you downloaded it from this repository.

Your progress is stored in `%APPDATA%\IDFX Coach\progress.db`. Uninstalling the app keeps that file.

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
| `npm run build` then `npm run test:faults` | Locked progress file, midnight, stray keys, focus |
| `npm run dist:win` | Build the Windows installer (run on Windows) |

## Where things are

- `config/exam.json`: exam format, blueprint weights and tasks
- `content/`: questions, scenarios and drawings, separate from app code
- `schemas/`: the rules content must pass
- `src/core`: scoring and session logic; `src/main`: database and window; `src/renderer`: screens
- `docs/stage-1/`: [source report](docs/stage-1/source-report.md), [architecture](docs/stage-1/architecture.md), wireframes

The study books are never stored here. PDFs and extracted text are blocked by `.gitignore`, and the build fails if one reaches the package.
