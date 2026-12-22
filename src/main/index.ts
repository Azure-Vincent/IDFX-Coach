import { app, BrowserWindow, dialog, ipcMain, Menu, session, shell } from 'electron'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Bootstrap, ExamConfig, PracticeSession, Question, Settings, Vignette } from '../core/types'
import { reconcile } from '../core/session'
import { Store } from './db'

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
  const questions = all<Question>('questions')
  const vignettes = all<Vignette>('vignettes')
  const exhibits = Object.fromEntries(readdirSync(join(root, 'content', 'exhibits')).filter(f => f.endsWith('.svg')).map(f =>
    [`exhibits/${f}`, `data:image/svg+xml;base64,${readFileSync(join(root, 'content', 'exhibits', f)).toString('base64')}`]))
  const byId = new Map(questions.map(q => [q.id, q]))
  const links = new Set(questions.flatMap(q => [...q.sources.map(s => s.url), ...(q.codeRefs ?? []).map(c => c.confirmedIn)]))
  store = new Store(join(app.getPath('userData'), 'progress.db'))

  const saved = store.session()
  if (saved) store.saveSession(reconcile(saved, byId))

  ipcMain.handle('bootstrap', (): Bootstrap => ({ exam, questions, vignettes, exhibits, settings: store.settings(), session: store.session(), progress: store.progress(), version: app.getVersion() }))
  ipcMain.handle('saveSession', (_e, s: PracticeSession | null) => store.saveSession(s))
  ipcMain.handle('submit', (_e, s: PracticeSession) => {
    const q = byId.get(s.items[s.index]?.questionId ?? '')
    if (!q) throw new Error('Unknown question')
    return store.submit(s, q)
  })
  ipcMain.handle('saveSettings', (_e, s: Settings) => { store.saveSettings(s); win?.webContents.setZoomFactor(store.settings().textScale) })
  ipcMain.handle('openSource', (_e, url: string) => { if (links.has(url) && url.startsWith('https://')) return shell.openExternal(url) })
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
    done({ cancel: !/^(file|data|devtools|blob):/.test(d.url) && !(dev && new URL(d.url).host === new URL(dev).host) }))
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
    if (app.isPackaged) Menu.setApplicationMenu(null)
    try { start(); open() } catch (e) { dialog.showErrorBox('IDFX Coach could not start', e instanceof Error ? e.message : String(e)); app.exit(1) }
  })
}
