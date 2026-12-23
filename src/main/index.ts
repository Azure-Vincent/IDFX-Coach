import { app, BrowserWindow, dialog, ipcMain, Menu, session, shell } from 'electron'
import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Bootstrap, CardState, Cause, CodeBook, Drill, ExamConfig, Flashcard, GlossaryTerm, LabData, Lesson, LookupTask, MockExam, Mode, OccupancyCase, PracticeSession, Question, QuestionEdit, QuestionReport, Rating, Settings, Vignette } from '../core/types'
import { applyOverride, editError, REPORTS } from '../core/edits'
import { finish, refit } from '../core/mock'
import { reconcile } from '../core/session'
import { scale, Store } from './db'

const root = app.isPackaged ? process.resourcesPath : app.getAppPath()
const json = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8'))
const all = <T>(dir: string): T[] => readdirSync(join(root, 'content', dir)).filter(f => f.endsWith('.json')).sort().flatMap(f => json<T[]>(join(root, 'content', dir, f)))

// Tests point this at a throwaway folder so they never touch real progress.
app.setPath('userData', process.env.IDFX_DATA_DIR || join(app.getPath('appData'), 'IDFX Coach'))
// Chromium's own background traffic. The spell checker is off too, because it downloads dictionaries.
app.commandLine.appendSwitch('disable-background-networking')
app.commandLine.appendSwitch('disable-component-update')
// Nothing in the app needs a network, so no host name can be looked up and no proxy is used.
if (!process.env.ELECTRON_RENDERER_URL) {
  app.commandLine.appendSwitch('no-proxy-server')
  app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND')
}

let win: BrowserWindow | null = null
let store: Store

function start() {
  const exam = json<ExamConfig>(join(root, 'config', 'exam.json'))
  const originals = new Map(all<Question>('questions').map(q => [q.id, q]))
  const vignettes = all<Vignette>('vignettes')
  const lessons = all<Lesson>('lessons')
  const glossary = json<GlossaryTerm[]>(join(root, 'content', 'glossary.json'))
  const clashes = json<string[][]>(join(root, 'content', 'mock-clashes.json'))
  const flashcards = all<Flashcard>('flashcards')
  const lab = json<LabData>(join(root, 'content', 'code-lab.json')), cases = json<OccupancyCase[]>(join(root, 'content', 'occupancy-cases.json'))
  const books = json<CodeBook[]>(join(root, 'content', 'code-outline.json')), lookups = all<LookupTask>('lookup')
  const exhibits = Object.fromEntries(readdirSync(join(root, 'content', 'exhibits')).filter(f => f.endsWith('.svg')).map(f =>
    [`exhibits/${f}`, `data:image/svg+xml;base64,${readFileSync(join(root, 'content', 'exhibits', f)).toString('base64')}`]))
  const links = new Set([...originals.values(), ...lessons, ...flashcards, ...cases, ...lookups].flatMap(x => [...x.sources.map(s => s.url), ...('codeRefs' in x ? x.codeRefs ?? [] : []).map(c => c.confirmedIn)]))
  for (const b of books) for (const u of [b.url, ...b.chapters.map(c => c.url)]) links.add(u)
  store = new Store(join(app.getPath('userData'), 'progress.db'))
  // The questions with the learner's own reports and edits in place
  const own = store.overrides(), byId = new Map([...originals].map(([id, q]) => [id, applyOverride(q, own.get(id))]))
  const change = (id: string, write: (q: Question) => void) => {
    const q = originals.get(id)
    if (!q) throw new Error('Unknown question')
    write(q)
    const now = applyOverride(q, store.overrides().get(id))
    byId.set(id, now)
    return now
  }

  // Fitted to the current questions when read. Nothing is written at start, so a locked file cannot stop the app from opening.
  const sessions = () => Object.fromEntries(Object.values(store.sessions()).flatMap(s => { const fit = reconcile(s, byId); return fit ? [[s.mode, fit]] : [] }))

  const mock = () => { const e = store.openMock(); return e && refit(e, byId) }

  ipcMain.handle('bootstrap', (): Bootstrap => ({ exam, questions: [...byId.values()], vignettes, lessons, glossary, flashcards, exhibits, settings: store.settings(), sessions: sessions(), history: store.history(), mock: mock(), clashes, lab, cases, books, lookups, version: app.getVersion() }))
  ipcMain.handle('saveSession', (_e, mode: Mode, s: PracticeSession | null) => store.saveSession(mode, s))
  ipcMain.handle('submit', (_e, s: PracticeSession) => {
    const q = byId.get(s.items[s.index]?.questionId ?? '')
    if (!q) throw new Error('Unknown question')
    return store.submit(s, q)
  })
  ipcMain.handle('saveMock', (_e, e: MockExam) => store.saveMock(e))
  ipcMain.handle('finishMock', (_e, e: MockExam) => store.finishMock(finish(refit(e, byId), byId), byId))
  ipcMain.handle('saveSettings', (_e, s: Settings) => {
    // The new text size shows at once, even when the save has to be tried again.
    win?.webContents.setZoomFactor(scale(s.textScale)); store.saveSettings(s)
  })
  ipcMain.handle('saveDrill', (_e, d: Drill) => {
    if (!(d.kind === 'lab' ? lab.skills : lookups).some(x => x.id === d.item)) throw new Error('Unknown item')
    return store.saveDrill({ kind: d.kind, item: d.item, correct: d.correct === true, seconds: Math.max(0, Number(d.seconds) || 0) })
  })
  ipcMain.handle('setCause', (_e, id: string, cause: Cause | null) => store.setCause(id, cause))
  ipcMain.handle('reportQuestion', (_e, id: string, r: Pick<QuestionReport, 'kind' | 'note'> | null) => change(id, () => {
    if (r && !REPORTS.some(([k]) => k === r.kind)) throw new Error('Unknown kind of report')
    store.setReport(id, r && { kind: r.kind, note: String(r.note).slice(0, 2000) })
  }))
  ipcMain.handle('editQuestion', (_e, id: string, e: QuestionEdit | null) => change(id, q => {
    const wrong = e && editError(q, e)
    if (wrong) throw new Error(wrong)
    store.setEdit(id, q.revision, e)
  }))
  ipcMain.handle('reviewCard', (_e, c: CardState, r: Rating) => store.reviewCard(c, r))
  ipcMain.handle('markLessonRead', (_e, id: string, rev: number, read: boolean) => store.markLessonRead(id, rev, read))
  ipcMain.handle('flagLesson', (_e, id: string, on: boolean) => store.flagLesson(id, on))
  ipcMain.handle('choosePdf', async () => {
    const r = await dialog.showOpenDialog(win!, { title: 'Choose your guidebook PDF', properties: ['openFile'], filters: [{ name: 'PDF', extensions: ['pdf'] }] })
    return r.filePaths[0] ?? null
  })
  ipcMain.handle('openGuidebook', (_e, page: number) => openPdf(store.settings(), page))
  ipcMain.handle('openSource', (_e, url: string) => { if (links.has(url) && url.startsWith('https://')) return shell.openExternal(url) })
}

/** Shows the learner's own PDF in a plain window. It has no access to the app, and nothing is copied. */
let pdf: BrowserWindow | null = null
async function openPdf(s: Settings, page: number): Promise<string | null> {
  if (!s.guidebookPath) return 'Link your guidebook PDF in Settings first.'
  if (!/\.pdf$/i.test(s.guidebookPath) || !existsSync(s.guidebookPath)) return 'The linked PDF was moved or deleted. Link it again in Settings.'
  // The viewer shows only a blank error for other files. A PDF names itself in its first 1024 bytes.
  try {
    const head = Buffer.alloc(1024), file = openSync(s.guidebookPath, 'r')
    try { readSync(file, head) } finally { closeSync(file) }
    if (!head.includes('%PDF-')) return 'The linked file is not a readable PDF. Choose another in Settings.'
  } catch { return 'The linked PDF could not be read. Check that you can open it in another program.' }
  const at = page + s.guidebookOffset
  if (!Number.isInteger(at) || at < 1) return 'That page number is not valid.'
  // A new window each time, because the viewer ignores a changed page number in the same file.
  const old = pdf, place = old?.getNormalBounds()
  const w = pdf = new BrowserWindow({ width: 900, height: 1000, ...place, title: 'Guidebook', autoHideMenuBar: true, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, plugins: true, spellcheck: false } })
  old?.destroy()
  // A link inside the PDF must not open anything else, on the network or on this computer.
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  w.webContents.on('will-navigate', e => e.preventDefault())
  w.on('page-title-updated', e => e.preventDefault())
  // Closing the app closes the PDF too. Otherwise its window would keep the app running unseen.
  const main = win, close = () => w.destroy()
  main?.once('closed', close)
  w.on('closed', () => { main?.removeListener('closed', close); if (pdf === w) pdf = null })
  try { await w.loadURL(`${pathToFileURL(s.guidebookPath).href}#page=${at}`); return null }
  catch {
    // A second click replaced this window before it finished loading.
    if (pdf !== w) return null
    if (!w.isDestroyed()) w.destroy()
    return 'The PDF could not be opened.'
  }
}

function open() {
  const dev = !app.isPackaged && process.env.ELECTRON_RENDERER_URL
  session.defaultSession.setSpellCheckerLanguages([])
  session.defaultSession.setSpellCheckerEnabled(false)
  win = new BrowserWindow({
    width: 1200, height: 820, minWidth: 480, minHeight: 480, show: false, title: 'IDFX Coach', autoHideMenuBar: true,
    webPreferences: { preload: join(__dirname, '../preload/index.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false }
  })
  // The app is offline: refuse every network request, new window and navigation.
  const page = dev || pathToFileURL(join(__dirname, '../renderer/index.html')).href
  session.defaultSession.webRequest.onBeforeRequest((d, done) =>
    done({ cancel: !/^(file|data|devtools|blob|chrome-extension|chrome):/.test(d.url) && !(dev && new URL(d.url).host === new URL(dev).host) }))
  session.defaultSession.setPermissionRequestHandler((_w, _p, done) => done(false))
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', e => e.preventDefault())
  // Zooming the page, rather than the font alone, lets the layout reflow for large text.
  win.webContents.on('did-finish-load', () => win?.webContents.setZoomFactor(store.settings().textScale))
  win.once('ready-to-show', () => win?.show())
  win.on('closed', () => { win = null })
  void win.loadURL(page)
}

// A second copy hands over to the first and never opens the database.
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => { if (win?.isMinimized()) win.restore(); win?.focus() })
  app.on('window-all-closed', () => app.quit())
  app.on('will-quit', () => store?.close())
  app.whenReady().then(() => {
    // Electron's own menu has zoom shortcuts that would work against the text size setting.
    if (!process.env.ELECTRON_RENDERER_URL) Menu.setApplicationMenu(null)
    try { start(); open() } catch (e) { dialog.showErrorBox('IDFX Coach could not start', e instanceof Error ? e.message : String(e)); app.exit(1) }
  })
}
