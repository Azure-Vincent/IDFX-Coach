// Question types: a 40-question practice session by keyboard, reports and edits, a crash and resume, a mouse drag, a locked file, accessibility, offline.
// Usage: node scripts/app-test.mjs [path to packaged app]
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { app, audit, content, crash, data, launch, nav, page, problems, run, shot, shots, tabTo } from './app-driver.mjs'

const bank = new Map(content('questions').map(q => [q.stem, q]))
const COUNT = 40
async function resume() { await nav('Practice'); await page.getByRole('button', { name: 'Resume session' }).click() }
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

await run('Question test', async () => {
  await nav('Practice')
  await audit('practice')
  await shot('home')
  const types = new Set(); let crashed = false, asked = 0
  /** Answers one whole session by keyboard. Its questions are drawn at random. */
  const sit = async count => {
    await page.locator('#count').selectOption(String(count))
    await page.getByRole('button', { name: 'Start practice' }).click()
    const total = Number((await page.locator('.top .count').textContent()).match(/of (\d+)/)[1])
    assert.ok(total >= count, 'the bank fills a session')
    const seen = new Set(); let right = 0; asked += total
    for (let n = 0; n < total; n++) {
      const q = await current()
      assert.ok(q, 'question on screen is in the bank'); seen.add(q.id); types.add(q.type); assert.ok(q.status === 'verified' && q.pool !== 'mock', `${q.id} may be shown`)
      const good = n % 3 !== 2
      await answer(q, good)
      const submit = () => page.getByRole('button', { name: 'Submit answer' })
      if (!crashed && q.type === 'drag_place' && n > 1) {
        // Kill the process with an answer entered but not sent, then resume.
        await page.waitForTimeout(300); await crash(); await launch(); crashed = true
        await resume()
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
      // The explanation shows at once, or else the result has about half of the space above the bar at the foot of the window
      const shown = await page.evaluate(text => {
        const top = document.querySelector('.top').getBoundingClientRect().bottom, foot = document.querySelector('.next').getBoundingClientRect().top
        const told = [...document.querySelectorAll('.feedback p')].find(p => p.textContent === text).getBoundingClientRect(), at = document.querySelector('.feedback').getBoundingClientRect().top
        return told.bottom <= foot && at >= top - 1 ? 1 : (foot - at) / (foot - top)
      }, q.explanation)
      if (shown < 0.48) problems.push(`${q.id}: only ${Math.round(shown * 100)}% of the window shows the result`)
      if (n < 12) await audit(`${q.id} feedback`)
      if (first) await shot(`${q.vignetteId ? 'vignette-' : ''}${q.type}-feedback`)
      if (n === 1) { await crash(); await launch(); await resume(); await page.locator('.feedback').waitFor() }
      await tabTo(page.getByRole('button', { name: /Next question|Finish session/ })); await page.keyboard.press('Enter')
      if (n + 1 < total) await page.waitForFunction(s => document.querySelector('.stem') && document.querySelector('.stem').textContent !== s, q.stem)
    }
    assert.equal(seen.size, total, 'every question was shown once'); 
    await page.getByText(`${right} of ${total} correct`).waitFor()
    await page.getByRole('button', { name: 'Done' }).click()
    await nav('Practice')
  }
  await sit(COUNT)
  // A type that the draw left out gets a session of its own
  for (const [type, label] of [['multiple_choice', 'Multiple choice'], ['fill_blank', 'Fill in the blank'], ['hot_spot', 'Hot spot'], ['drag_place', 'Drag and place']])
    if (!types.has(type) || (type === 'drag_place' && !crashed)) {
      await page.getByRole('checkbox', { name: label }).check(); await sit(5); await page.getByRole('checkbox', { name: label }).uncheck()
    }
  assert.ok(crashed); assert.equal(types.size, 4, 'all question types came up')

  // Mouse drag
  await page.getByRole('checkbox', { name: 'Drag and place' }).check()
  await page.getByRole('button', { name: 'Start practice' }).click()
  await page.locator('.pan').evaluate(e => e.scrollIntoView({ block: 'end' }))
  // Slow machines need a moment to redraw after a drop, so each drag waits for its result.
  const filled = (i, why) => page.waitForFunction(n => document.querySelectorAll('.zone')[n].classList.contains('filled'), i, { timeout: 5000 }).catch(() => assert.fail(why))
  // Move in steps, as a hand does, and wait until the drag has fully ended before the next one.
  const middle = async l => { await l.scrollIntoViewIfNeeded(); const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }
  const drag = async (from, to) => {
    await page.evaluate(() => { window.ended = false; document.addEventListener('dragend', () => { window.ended = true }, { once: true }) })
    await page.mouse.move(...await middle(from)); await page.mouse.down(); await page.mouse.move(...await middle(to), { steps: 12 }); await page.mouse.up()
    await page.waitForFunction(() => window.ended, null, { timeout: 5000 }).catch(() => assert.fail('a mouse drag starts and ends'))
  }
  await drag(page.locator('.token').first(), page.locator('.zone').nth(1)); await filled(1, 'mouse drag places an item')
  await drag(page.locator('.zone').nth(1), page.locator('.zone').nth(0)); await filled(0, 'a placed item can be dragged on')

  await page.getByRole('button', { name: 'Enlarge drawing' }).click(); await audit('enlarged drawing'); await shot('enlarged')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('dialog[open]').count(), 0, 'Escape closes the enlarged drawing')

  // Leaving keeps keyboard focus in the page
  await page.getByRole('button', { name: 'Save and leave' }).press('Enter')
  await page.waitForFunction(() => document.activeElement?.tagName === 'MAIN')
  await resume()

  // Report and edit: the question leaves the sessions, and comes back when undone
  await nav('Practice'); await page.getByRole('button', { name: 'Clear filters' }).or(page.getByRole('heading', { name: 'Filters' })).first().click()
  const ready = async () => Number((await page.locator('[role=status]').first().textContent()).match(/^\d+/)[0]), before = await ready()
  await page.getByRole('checkbox', { name: 'Multiple choice' }).check()
  await page.getByRole('button', { name: /Start new|Start practice/ }).click()
  const m = await current()
  await answer(m, true); await confident(); await page.getByRole('button', { name: 'Submit answer' }).click(); await page.locator('.feedback').waitFor()
  await page.getByRole('button', { name: 'Report a problem' }).click(); await audit('report'); await shot('report')
  await page.getByRole('button', { name: 'Save report' }).click(); await page.getByText('Choose what is wrong.').waitFor()
  await page.getByRole('radio', { name: 'The wording is unclear' }).check(); await page.getByRole('button', { name: 'Save report' }).click()
  await page.getByText('reported by you').waitFor()
  assert.match(await page.evaluate(() => document.activeElement?.textContent), /report/i, 'focus returns to the button')
  await page.getByRole('button', { name: 'Edit question' }).click(); await audit('edit'); await shot('edit')
  await page.locator('.tool textarea').first().fill('A changed question?'); await page.getByRole('button', { name: 'Save changes' }).click()
  await page.getByText('A changed question?').first().waitFor()
  await page.getByRole('button', { name: 'Save and leave' }).click()
  await app.close(); await launch(); await nav('Practice')
  await page.getByText('A changed question?').waitFor(); await audit('changed questions'); await shot('changed')
  assert.equal(await ready(), before - 1, 'a reported question stays out')
  await page.getByRole('button', { name: /Clear report/ }).click(); await page.getByRole('button', { name: /Clear report/ }).waitFor({ state: 'detached' })
  assert.equal(await ready(), before - 1, 'an unchecked edit stays out')
  await page.getByRole('button', { name: /Restore original/ }).click(); await page.getByText('There are none now.').waitFor()
  assert.equal(await ready(), before, 'the original is back')
  await resume(); assert.equal((await current())?.id, m.id, 'the original text is back')
  await page.getByRole('button', { name: 'Next question' }).click()

  // Text size keys work inside a question, stop at each end, and match Settings. The clock can be hidden, and time is still recorded.
  const zoom = async want => { for (let i = 0; ; i++) { const z = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getZoomFactor()); if (Math.abs(z - want) < 0.01) return; assert.ok(i < 40, `text size ${z}, not ${want}`); await page.waitForTimeout(50) } }
  for (const [key, want] of [['Equal', 1.1], ['Shift+Equal', 1.2], ['Minus', 1.1], ['0', 1], ['Minus', 0.9], ['Minus', 0.9], ['NumpadAdd', 1], ['Equal', 1.1]]) { await page.keyboard.press(`Control+${key}`); await zoom(want) }
  assert.equal(await page.locator('.top .time').count(), 1)
  await nav('Settings'); assert.equal(await page.locator('#size').inputValue(), '1.1', 'the keys change the setting itself')
  await page.keyboard.press('Control+0'); await zoom(1)
  await page.getByRole('checkbox', { name: 'Show the running timer on questions' }).uncheck()
  await resume(); assert.equal(await page.locator('.top .time').count(), 0, 'the clock is hidden')
  const spent = () => { const db = new DatabaseSync(join(data, 'progress.db'), { readOnly: true, timeout: 5000 }); try { const s = JSON.parse(db.prepare("SELECT data FROM sessions WHERE mode = 'practice'").get().data); return s.items[s.index].seconds } finally { db.close() } }
  const was = spent(); await page.waitForTimeout(2500); assert.ok(spent() > was, 'time is recorded with the clock hidden')

  // Another program locks the progress file: warn, keep the question, then recover
  const lock = new DatabaseSync(join(data, 'progress.db'), { timeout: 5000 }); lock.exec('BEGIN IMMEDIATE')
  await page.getByText('not saved yet').waitFor({ timeout: 20000 })
  assert.equal(await page.locator('.stem').count(), 1, 'the question stays open when a save fails')
  lock.exec('ROLLBACK'); lock.close()
  await page.getByText('not saved yet').waitFor({ state: 'detached', timeout: 20000 })

  // Dark theme, largest text, smallest window
  await nav('Settings')
  await page.getByRole('radio', { name: 'Dark' }).check(); await page.locator('#size').selectOption('1.6'); await audit('settings dark')
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(480, 640))
  await page.waitForTimeout(300)
  for (const view of ['Today', 'Lessons', 'Weak spots', 'Flashcards', 'Mistakes', 'Settings', 'Practice']) { await nav(view); await audit(`${view} dark, small, large text`) }
  await resume(); await audit('question dark, small, large text'); await shot('small-dark')

  // Offline
  const net = await app.evaluate(({ net }) => new Promise(done => { const r = net.request({ url: 'https://example.com', useSessionCookies: false }); r.on('response', () => done('reached')); r.on('error', e => done(e.message)); r.end() }))
  assert.match(net, /BLOCKED_BY_CLIENT/, 'network requests are refused')
  await app.close(); await launch()
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark', 'settings survive a restart')
  await resume(); assert.equal(await page.locator('.top .time').count(), 0, 'the clock stays hidden')
  return `${asked} questions answered by keyboard, report and edit undone, 2 crashes resumed`
})
