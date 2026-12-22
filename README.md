# IDFX Coach

An offline Windows 10/11 study app for the NCIDQ Interior Design Fundamentals Exam (IDFX). No account, no telemetry, no network access.

**Status: stage 2 of 6.** Practice works with every question type and saves progress. The 38 sample questions are original but **not verified**, so they are labelled as samples and kept out of your progress figures.

Not affiliated with CIDQ. No question here is, or claims to be, a real exam item.

## Install and test

1. On GitHub, open **Actions**, then the latest **Windows build** run.
2. Under **Artifacts**, download **IDFX-Coach-Windows** and unzip it.
3. Run `IDFX-Coach-Setup-0.2.0.exe`. It installs for your Windows user only.

The installer is not code-signed, so Windows SmartScreen shows a warning. Choose **More info**, then **Run anyway**, only if you downloaded it from this repository.

Your progress is stored in `%APPDATA%\IDFX Coach\progress.db`. Uninstalling the app keeps that file.

## Develop

Needs Node.js 22 or later.

| Command | What it does |
|---|---|
| `npm ci` | Install the tools |
| `npm run dev` | Run the app with live reload |
| `npm run check:content` | Validate questions, scenarios and drawings |
| `npm test` | Scoring, session and database tests |
| `npm run build` then `npm run test:app` | Drive the real app: every sample by keyboard, crash and resume, accessibility, offline |
| `npm run dist:win` | Build the Windows installer (run on Windows) |

## Where things are

- `config/exam.json`: exam format, blueprint weights and tasks
- `content/`: questions, scenarios and drawings, separate from app code
- `schemas/`: the rules content must pass
- `src/core`: scoring and session logic; `src/main`: database and window; `src/renderer`: screens
- `docs/stage-1/`: [source report](docs/stage-1/source-report.md), [architecture](docs/stage-1/architecture.md), wireframes

The study books are never stored here. PDFs and extracted text are blocked by `.gitignore`, and the build fails if one reaches the package.
