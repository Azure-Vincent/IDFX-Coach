// Windows only, and only on a throwaway machine: installs the real installer, uses the installed app, installs over it, uninstalls it, and checks that progress survives each step.
// It uses the real progress folder, so it refuses to run where IDFX Coach is already in use.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { _electron } from 'playwright-core'

assert.equal(process.platform, 'win32', 'run this on Windows')
const version = JSON.parse(readFileSync('package.json', 'utf8')).version
const setup = join('release', `IDFX-Coach-Setup-${version}.exe`), data = join(process.env.APPDATA, 'IDFX Coach'), file = join(data, 'progress.db')
assert.ok(existsSync(setup), `${setup} was built`); assert.ok(!existsSync(file), `${file} exists already, so this computer may hold real progress`)
// Started from PowerShell 7, Windows PowerShell would look for its modules in the wrong place.
const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toLowerCase() !== 'psmodulepath'))
const ps = code => execFileSync('powershell', ['-NoProfile', '-Command', `${code}; exit 0`], { encoding: 'utf8', env: clean }).trim()
const entry = () => { const out = ps("Get-ItemProperty HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\* -ErrorAction SilentlyContinue | Where-Object DisplayName -like 'IDFX Coach*' | Select-Object DisplayName, DisplayVersion, UninstallString | ConvertTo-Json -Compress"); return out ? JSON.parse(out) : null }
const until = async (f, why) => { for (let i = 0; i < 120; i++) { if (f()) return; await new Promise(r => setTimeout(r, 500)) } assert.fail(why) }
const install = () => { const r = spawnSync(setup, ['/S'], { timeout: 180_000 }); assert.equal(r.status, 0, `the installer ended with ${r.status ?? r.error}`) }
const found = () => { const e = entry(); assert.ok(e, 'Windows lists the app'); assert.ok(!Array.isArray(e), 'the app is listed once'); assert.equal(e.DisplayVersion, version); const un = /^"([^"]+)"/.exec(e.UninstallString)[1]; return { un, dir: join(un, '..'), exe: join(un, '..', 'IDFX Coach.exe') } }
/** Opens the installed app as the learner would, with no test settings. */
async function use(work) {
  const env = { ...process.env }; delete env.IDFX_DATA_DIR
  const app = await _electron.launch({ executablePath: found().exe, env })
  try { const page = await app.firstWindow(); page.setDefaultTimeout(15_000); await page.getByRole('heading', { name: 'Today', level: 1 }).waitFor(); await work(page) } finally { await app.close() }
}
const lesson = async page => { await page.getByRole('navigation').getByRole('button', { name: 'Lessons', exact: true }).click(); await page.getByRole('button', { name: 'Record the site before you judge it', exact: true }).click() }
const kept = async page => { await lesson(page); await page.getByRole('button', { name: 'Mark as unread' }).waitFor() }

install()
const { exe, un, dir } = found(); await until(() => existsSync(exe), 'the app is installed')
assert.ok(exe.toLowerCase().startsWith(process.env.LOCALAPPDATA.toLowerCase()), `installed for this user only: ${exe}`)
const links = ps("Get-ChildItem \"$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs\", ([Environment]::GetFolderPath('Desktop')) -Recurse -Filter 'IDFX Coach.lnk' | ForEach-Object FullName").split(/\r?\n/).filter(Boolean)
assert.ok(links.some(l => l.includes('Start Menu')), 'the Start menu has the app')
await use(async page => { await lesson(page); await page.getByRole('button', { name: 'Mark as read' }).click(); await page.getByRole('button', { name: 'Mark as unread' }).waitFor() })
assert.ok(existsSync(file), 'progress is in the user folder')
install(); await use(kept) // over the first, as an update does
const removed = spawnSync(un, ['/S'], { timeout: 180_000 }); assert.equal(removed.status, 0)
await until(() => !existsSync(exe) && !entry(), 'the app is uninstalled'); await until(() => !existsSync(dir) || !readdirSync(dir).length, 'nothing is left in the app folder')
assert.ok(links.every(l => !existsSync(l)), 'the shortcuts are gone'); assert.ok(statSync(file).size > 0, 'uninstalling keeps the progress')
install(); await use(kept)
console.log(`Installer test passed: installed ${version} in ${dir}, used, installed over, uninstalled and installed again, with progress kept each time`)
