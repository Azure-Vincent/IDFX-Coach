// Starts and drives the real app for the test scripts. Set SHOTS=folder to save screenshots.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron } from 'playwright-core'

const exe = process.argv[2]
export const shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')
/** All items of one content type, such as "questions" */
export const content = dir => readdirSync(`content/${dir}`).flatMap(f => JSON.parse(readFileSync(`content/${dir}/${f}`, 'utf8')))
export const data = mkdtempSync(join(tmpdir(), 'idfx-app-'))
export const problems = []
export let app, page
let launches = 0

export async function launch() {
  const flags = [...(process.platform === 'linux' ? ['--no-sandbox'] : []), `--log-net-log=${join(data, `net-${++launches}.json`)}`]
  app = await _electron.launch({ ...(exe ? { executablePath: exe, args: flags } : { args: [...flags, '.'] }), env: { ...process.env, IDFX_DATA_DIR: data } })
  page = await app.firstWindow()
  page.setDefaultTimeout(8000)
  page.on('pageerror', e => problems.push(`page error: ${e.message}`))
  page.on('console', m => m.type() === 'error' && problems.push(`console: ${m.text()}`))
  await page.getByRole('heading', { name: 'Today', level: 1 }).waitFor()
}
export async function crash() {
  // On Windows, Playwright starts the app through a shell, so app.process() is the shell. Kill the app itself.
  const pid = await app.evaluate(() => process.pid)
  const gone = new Promise(r => app.process().once('exit', r))
  process.kill(pid, 'SIGKILL'); await gone
  await new Promise(r => setTimeout(r, 500))
}
export const nav = name => page.getByRole('navigation').getByRole('button', { name, exact: true }).click()
export const shot = async name => { if (shots) await page.screenshot({ path: join(shots, `${name}.png`) }) }
export async function tabTo(locator, back = false) {
  for (let i = 0; i < 70; i++) {
    if (await locator.evaluate(e => e === document.activeElement)) return
    await page.keyboard.press(back ? 'Shift+Tab' : 'Tab')
  }
  throw new Error(`Keyboard could not reach ${locator}`)
}
/** The answer option with exactly this text. One option can contain the text of another. */
export const option = text => page.locator('.option').filter({ has: page.getByText(text, { exact: true }) })
export async function audit(where) {
  await page.evaluate(axe)
  const found = await page.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }))
  found.violations.forEach(v => problems.push(`${where}: ${v.id} on ${v.nodes.map(n => n.target).slice(0, 3)}`))
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) problems.push(`${where}: sideways scrolling`)
}
/** Runs a test, then checks the app's own network log, prints any problem and cleans up. */
export async function run(name, test) {
  try {
    await launch()
    const passed = await test()
    await app.close()
    // The log must show no attempt to reach any host, other than a deliberately refused test request.
    for (let i = 1; i <= launches; i++) {
      const hosts = readFileSync(join(data, `net-${i}.json`), 'utf8').match(/"(?:host|url)":"(?!file:|data:|devtools:|chrome)[^"]+"/g) ?? []
      hosts.filter(h => !h.includes('example.com')).forEach(h => problems.push(`network attempt: ${h}`))
    }
    if (problems.length) { console.error([...new Set(problems)].join('\n')); process.exitCode = 1 } else console.log(`${name} passed: ${passed}`)
  } catch (e) {
    await shot(`failure-${name.replaceAll(' ', '-')}`).catch(() => {}); console.error(e, problems); process.exitCode = 1
    await app?.evaluate(() => process.pid).then(pid => process.kill(pid, 'SIGKILL')).catch(() => app?.process().kill('SIGKILL'))
  } finally { await new Promise(r => setTimeout(r, 500)); rmSync(data, { recursive: true, force: true, maxRetries: 5 }) }
}
