// Drives the real app: every sample by keyboard, a crash and resume, a mouse drag, accessibility, offline.
// Usage: node scripts/app-test.mjs [path to packaged app]   (set SHOTS=folder to save screenshots)
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron } from 'playwright-core'

const exe = process.argv[2], shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')
const bank = new Map(readdirSync('content/questions').flatMap(f => JSON.parse(readFileSync(`content/questions/${f}`, 'utf8'))).map(q => [q.stem, q]))
const samples = [...bank.values()].filter(q => q.pool === 'practice' && q.status !== 'retired')
const data = mkdtempSync(join(tmpdir(), 'idfx-app-'))
const problems = []
let app, page, launches = 0

async function launch() {
  const flags = [...(process.platform === 'linux' ? ['--no-sandbox'] : []), `--log-net-log=${join(data, `net-${++launches}.json`)}`]
  app = await _electron.launch({ ...(exe ? { executablePath: exe, args: flags } : { args: [...flags, '.'] }), env: { ...process.env, IDFX_DATA_DIR: data } })
  page = await app.firstWindow()
  page.setDefaultTimeout(8000)
  page.on('pageerror', e => problems.push(`page error: ${e.message}`))
  page.on('console', m => m.type() === 'error' && problems.push(`console: ${m.text()}`))
  await page.getByRole('heading', { name: 'Practice', level: 1 }).waitFor()
}
async function crash() {
  // On Windows, Playwright starts the app through a shell, so app.process() is the shell. Kill the app itself.
  const pid = await app.evaluate(() => process.pid)
  const gone = new Promise(r => app.process().once('exit', r))
  process.kill(pid, 'SIGKILL'); await gone
  await new Promise(r => setTimeout(r, 500))
}
const shot = async name => { if (shots) await page.screenshot({ path: join(shots, `${name}.png`) }) }
async function tabTo(locator, back = false) {
  for (let i = 0; i < 70; i++) {
    if (await locator.evaluate(e => e === document.activeElement)) return
    await page.keyboard.press(back ? 'Shift+Tab' : 'Tab')
  }
  throw new Error(`Keyboard could not reach ${locator}`)
}
async function audit(where) {
  await page.evaluate(axe)
  const found = await page.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }))
  found.violations.forEach(v => problems.push(`${where}: ${v.id} on ${v.nodes.map(n => n.target).slice(0, 3)}`))
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) problems.push(`${where}: sideways scrolling`)
}
const current = async () => bank.get(await page.locator('.stem').textContent())

async function answer(q, right) {
  if (q.type === 'multiple_choice') {
    const pick = right ? q.answer.optionId : q.options.find(o => o.id !== q.answer.optionId).id
    const texts = await page.locator('.option > span').allTextContents()
    await tabTo(page.locator('.option input').first())
    await page.keyboard.press('Space')
    for (let i = texts.indexOf(q.options.find(o => o.id === pick).text); i > 0; i--) await page.keyboard.press('ArrowDown')
  } else if (q.type === 'fill_blank') {
    await tabTo(page.locator('#fill')); await page.keyboard.type(String(q.answer.value + (right ? 0 : 7)))
  } else if (q.type === 'hot_spot') {
    const t = right ? q.exhibit.targets.find(t => t.id === q.answer.targetId) : q.exhibit.targets.find(t => t.id !== q.answer.targetId)
    await tabTo(page.getByRole('button', { name: t.label, exact: true })); await page.keyboard.press('Enter')
  } else {
    const want = Object.entries(q.answer.placements)
    if (!right) [want[0][1], want[1][1]] = [want[1][1], want[0][1]]
    for (const [token, target] of want) {
      const i = q.exhibit.tokens.findIndex(t => t.id === token), j = q.exhibit.targets.findIndex(t => t.id === target)
      await tabTo(page.locator('.token').nth(i)); await page.keyboard.press('Enter')
      await tabTo(page.locator('.zone').nth(j)); await page.keyboard.press('Enter')
    }
  }
}
async function confident() { await tabTo(page.locator('.confidence input').first()); await page.keyboard.press('Space'); await page.keyboard.press('ArrowDown') }

try {
  await launch()
  await audit('home')
  await shot('home')
  await page.locator('#count').selectOption('40')
  await page.getByRole('button', { name: 'Start practice' }).click()

  const seen = new Set(); let right = 0, crashed = false
  for (let n = 0; n < samples.length; n++) {
    const q = await current()
    assert.ok(q, 'question on screen is in the bank'); seen.add(q.id)
    const good = n % 3 !== 2
    await answer(q, good)
    const submit = () => page.getByRole('button', { name: 'Submit answer' })
    if (!crashed && q.type === 'drag_place' && n > 1) {
      // Kill the process with an answer entered but not sent, then resume.
      await page.waitForTimeout(300); await crash(); await launch(); crashed = true
      await page.getByRole('button', { name: 'Resume session' }).click()
      assert.equal((await current()).id, q.id, 'resumes on the same question')
      assert.equal(await page.locator('.zone.filled').count(), q.exhibit.tokens.length, 'placed items survive a crash')
    }
    await confident(); await tabTo(submit())
    const first = !shots || !readdirSync(shots).includes(`${q.vignetteId ? 'vignette-' : ''}${q.type}.png`)
    if (first) await shot(`${q.vignetteId ? 'vignette-' : ''}${q.type}`)
    const cut = await page.locator('.zone span').evaluateAll(all => all.filter(s => s.scrollWidth > s.parentElement.clientWidth || s.offsetHeight > s.parentElement.clientHeight).map(s => s.textContent))
    if (cut.length) problems.push(`${q.id}: label does not fit: ${cut}`)
    if (n < 12) await audit(`${q.id} before`)
    await page.keyboard.press('Enter')
    const heading = page.getByRole('heading', { name: good ? 'Correct' : 'Not correct', exact: true })
    await heading.waitFor()
    if (good) right++
    await page.waitForFunction(() => document.activeElement?.tagName === 'H2')
    if (n < 12) await audit(`${q.id} feedback`)
    if (first) await shot(`${q.vignetteId ? 'vignette-' : ''}${q.type}-feedback`)
    if (n === 1) { await crash(); await launch(); await page.getByRole('button', { name: 'Resume session' }).click(); await page.locator('.feedback').waitFor() }
    await tabTo(page.getByRole('button', { name: /Next question|Finish session/ })); await page.keyboard.press('Enter')
    if (n + 1 < samples.length) await page.waitForFunction(s => document.querySelector('.stem') && document.querySelector('.stem').textContent !== s, q.stem)
  }
  assert.equal(seen.size, samples.length, 'every sample was shown once'); assert.ok(crashed)
  await page.getByText(`${right} of ${samples.length} correct`).waitFor()
  await page.getByRole('button', { name: 'Back to practice' }).click()
  await page.getByRole('button', { name: 'Progress' }).click()
  await page.getByText(`${samples.length} sample answers are saved but not counted.`).waitFor()
  await audit('progress'); await shot('progress')

  // Mouse drag
  await page.getByRole('button', { name: 'Practice', exact: true }).click()
  await page.getByRole('checkbox', { name: 'Drag and place' }).check()
  await page.getByRole('button', { name: 'Start practice' }).click()
  await page.locator('.pan').evaluate(e => e.scrollIntoView({ block: 'end' }))
  await page.locator('.token').first().dragTo(page.locator('.zone').nth(1))
  assert.equal(await page.locator('.zone').nth(1).evaluate(e => e.classList.contains('filled')), true, 'mouse drag places an item')
  await page.locator('.zone').nth(1).dragTo(page.locator('.zone').nth(0))
  assert.equal(await page.locator('.zone').nth(0).evaluate(e => e.classList.contains('filled')), true, 'a placed item can be dragged on')

  await page.getByRole('button', { name: 'Enlarge drawing' }).click(); await audit('enlarged drawing'); await shot('enlarged')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('dialog[open]').count(), 0, 'Escape closes the enlarged drawing')

  // Leaving keeps keyboard focus in the page
  await page.getByRole('button', { name: 'Save and leave' }).press('Enter')
  await page.waitForFunction(() => document.activeElement?.tagName === 'MAIN')
  await page.getByRole('button', { name: 'Resume session' }).click()

  // Another program locks the progress file: warn, keep the question, then recover
  const lock = new DatabaseSync(join(data, 'progress.db')); lock.exec('BEGIN IMMEDIATE')
  await page.getByText('not saved yet').waitFor({ timeout: 20000 })
  assert.equal(await page.locator('.stem').count(), 1, 'the question stays open when a save fails')
  lock.exec('ROLLBACK'); lock.close()
  await page.getByText('not saved yet').waitFor({ state: 'detached', timeout: 20000 })

  // Dark theme, largest text, smallest window
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('radio', { name: 'Dark' }).check(); await page.locator('#size').selectOption('1.6'); await audit('settings dark')
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(480, 640))
  await page.waitForTimeout(300)
  for (const view of ['Progress', 'Settings', 'Practice']) { await page.getByRole('button', { name: view, exact: true }).click(); await audit(`${view} dark, small, large text`) }
  await page.getByRole('button', { name: 'Resume session' }).click(); await audit('question dark, small, large text'); await shot('small-dark')

  // Offline
  const net = await app.evaluate(({ net }) => new Promise(done => { const r = net.request({ url: 'https://example.com', useSessionCookies: false }); r.on('response', () => done('reached')); r.on('error', e => done(e.message)); r.end() }))
  assert.match(net, /BLOCKED_BY_CLIENT/, 'network requests are refused')
  await app.close(); await launch()
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark', 'settings survive a restart')
  await app.close()
  // The app's own network log must show no attempt to reach any host, other than the refused test request.
  for (let i = 1; i <= launches; i++) {
    const hosts = readFileSync(join(data, `net-${i}.json`), 'utf8').match(/"(?:host|url)":"(?!file:|data:|devtools:|chrome)[^"]+"/g) ?? []
    hosts.filter(h => !h.includes('example.com')).forEach(h => problems.push(`network attempt: ${h}`))
  }
  if (problems.length) { console.error([...new Set(problems)].join('\n')); process.exitCode = 1 }
  else console.log(`App test passed: ${samples.length} samples answered by keyboard, 2 crashes resumed`)
} catch (e) {
  await shot('failure').catch(() => {}); console.error(e, problems); process.exitCode = 1
  app?.process().kill('SIGKILL')
} finally { await new Promise(r => setTimeout(r, 500)); rmSync(data, { recursive: true, force: true, maxRetries: 5 }) }
