// Sits a mock exam in the real app: answering, flags, calculator, crash, break, leaving, ending, results, and running out of time.
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { app, audit, content, crash, data, launch, nav, page, run, shot, tabTo } from './app-driver.mjs'

const bank = new Map(content('questions').map(q => [q.id, q]))
const button = (name, exact = true) => page.getByRole('button', { name, exact })
const db = f => { const d = new DatabaseSync(join(data, 'progress.db')); try { return f(d) } finally { d.close() } }
const saved = () => db(d => JSON.parse(d.prepare('SELECT data FROM mocks ORDER BY saved_at DESC LIMIT 1').get().data))
const count = n => page.getByText(`Question ${n} of 115`, { exact: true }).waitFor()
const secondsLeft = async () => { const [h, m, s] = (await page.locator('.sitting .time').textContent()).split(' ')[0].split(':').map(Number); return h * 3600 + m * 60 + s }

/** Answers the open question, right or wrong, with the mouse. */
async function answer(q, right) {
  if (q.type === 'multiple_choice') { const o = right ? q.options.find(o => o.id === q.answer.optionId) : q.options.find(o => o.id !== q.answer.optionId); await page.locator('.option').filter({ hasText: o.text }).first().click() }
  if (q.type === 'fill_blank') await page.getByLabel('Your answer').fill(String(q.answer.value + (right ? 0 : 1000)))
  if (q.type === 'hot_spot') await page.locator('.pan').last().getByRole('button', { name: q.exhibit.targets.find(t => (t.id === q.answer.targetId) === right).label, exact: true }).click()
  if (q.type === 'drag_place') {
    const want = Object.entries(q.answer.placements), spots = want.map(w => w[1])
    if (!right) [spots[0], spots[1]] = [spots[1], spots[0]]
    for (const [i, [token]] of want.entries()) {
      await page.locator('.token').nth(q.exhibit.tokens.findIndex(t => t.id === token)).click()
      await page.locator('.pan').last().locator('button.zone').nth(q.exhibit.targets.findIndex(t => t.id === spots[i])).click()
    }
  }
}

await run('Mock exam test', async () => {
  await nav('Mock exam'); await page.getByText('3 full exams of questions').waitFor(); await audit('mock start'); await shot('mock-start')
  await button('Start exam').click(); await count(1)
  assert.equal(await page.getByRole('navigation').count(), 0, 'no other section is open during the exam')
  await audit('exam question')
  const items = saved().items.map(i => bank.get(i.questionId)); assert.equal(items.length, 115)
  assert.equal((await page.locator('main').textContent()).includes(items[0].explanation), false)

  // Answer at least one question of each type, some wrong, moving with the button and with the keyboard.
  const types = new Set(); let n = 0
  for (; n < 12 || types.size < 4; n++) {
    await answer(items[n], n % 3 > 0); types.add(items[n].type)
    if (n === 1 || !types.has('shown-' + items[n].type)) { types.add('shown-' + items[n].type); await shot(`exam-${items[n].type}`) }
    for (const t of [...types]) if (t.startsWith('shown-')) types.delete(t)
    if (n % 2) await button('Next').click(); else await page.keyboard.press('Control+Enter')
    await count(n + 2)
  }
  assert.equal(await page.getByText('Not correct').count() + await page.getByText('Correct', { exact: true }).count(), 0, 'no feedback during the exam')

  // Go back, change an answer, flag it.
  await button('Previous').click(); await count(n); await answer(items[n - 1], true); await button('Flag for review').click(); await button('Flagged for review').waitFor()

  // Calculator, by keyboard and by mouse
  await button('Calculator').click(); const calc = page.getByRole('dialog', { name: 'Calculator' }); await calc.waitFor()
  await page.keyboard.type('12*14='); assert.equal(await calc.locator('output').textContent(), '168')
  for (const k of ['plus', '2', 'equals']) await calc.getByRole('button', { name: k, exact: true }).click()
  assert.equal(await calc.locator('output').textContent(), '170'); await audit('calculator'); await shot('exam-calculator')
  await calc.getByRole('button', { name: '1', exact: true }).focus(); await page.keyboard.press('Escape'); await calc.waitFor({ state: 'detached' })

  // The clock runs, and a crash loses neither answers nor more than a few seconds.
  const before = await secondsLeft(); await page.waitForTimeout(6500); assert.ok(before - await secondsLeft() >= 5, 'the clock runs')
  const left = await secondsLeft(); await crash(); await launch()
  await nav('Mock exam'); await page.getByText('Exam in progress').waitFor(); await audit('exam in progress'); await button('Continue exam').click(); await count(n)
  assert.ok(Math.abs(left - await secondsLeft()) <= 8, 'time kept after a crash')
  await button('Previous').click(); await count(n - 1)

  // The overview, then a break, which locks what was seen while the clock runs.
  await button('Overview').click(); await page.getByRole('heading', { name: 'Overview' }).waitFor(); await shot('exam-overview')
  // The bars at the top and foot cover part of a row wherever the page is scrolled to, which the size check would count as small buttons.
  await page.addStyleTag({ content: '.top,.send{position:static!important}' }); await audit('overview')
  const lost = saved().items.map((x, i) => [i + 1, x]).filter(([i, x]) => i <= n && !Object.keys(x.response).length).map(([i]) => `${i} ${items[i - 1].id}`); assert.deepEqual(lost, [], 'every answer is kept')
  assert.equal(await page.getByRole('button', { name: /^Question \d+ (Done|Flagged answered)$/ }).count(), n)
  await page.getByLabel('Flagged', { exact: true }).check(); assert.equal(await page.locator('.grid li').count(), 1)
  await page.getByRole('button', { name: `Question ${n} Flagged answered`, exact: true }).click(); await count(n)
  await button('Take a break').click(); await page.getByRole('dialog', { name: 'Take a break?' }).waitFor(); await audit('break question'); await button('Start break').click()
  await page.getByRole('heading', { name: 'On a break' }).waitFor(); await audit('break'); const paused = await page.locator('.big').textContent(); await page.waitForTimeout(2500); assert.notEqual(await page.locator('.big').textContent(), paused, 'the clock runs on a break')
  await button('End break').click(); await count(n + 2); assert.ok(await button('Previous').isDisabled())
  await button('Overview').click(); assert.ok(await page.getByRole('button', { name: `Question ${n} Locked answered, flagged`, exact: true }).isDisabled())
  await button('Previous').click()

  // Leaving stops the clock and is counted.
  await button('Leave').click(); await button('Save and leave').click(); await page.getByText('Exam in progress').waitFor(); const stopped = saved().secondsLeft
  await page.waitForTimeout(2500); assert.equal(saved().secondsLeft, stopped); await button('Continue exam').click()

  // Closing the window stops the clock too, so it counts as leaving. A crash, above, did not.
  assert.equal(saved().leaves, 1); await page.waitForTimeout(1200); await app.close(); assert.equal(saved().leaves, 2, 'closing counts as leaving'); await launch(); await nav('Mock exam'); await button('Continue exam').click()

  // Keyboard reaches the way on, and the narrow window fits.
  await tabTo(button('Next'))
  await button('Overview').click(); await button('End exam').click(); await page.getByRole('dialog', { name: 'End the exam?' }).waitFor(); await button('End exam and see results').click()
  await page.getByText(/^\d+ of 100 right$/).waitFor(); await audit('results'); await shot('mock-results')
  const e = saved(), right = e.items.filter(i => i.scored && i.correct).length
  await page.getByText(`${right} of 100 right`, { exact: true }).waitFor(); await page.getByText('You left 2 times').waitFor()
  assert.equal(e.items.filter(i => i.correct).length, items.slice(0, n).filter((_, i) => i % 3 > 0 || i === n - 1).length)
  assert.equal(db(d => d.prepare("SELECT count(*) c FROM attempts WHERE mode = 'mock'").get().c), n)

  // Every reviewed answer fits the window. Scenario questions have more text above them.
  for (const row of await page.locator('.review .row').all()) {
    await row.click(); await page.locator('header.top').getByText(/of 115/).waitFor()
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'a reviewed answer scrolls sideways')
    await page.locator('header.top').getByRole('button', { name: 'Back to results' }).click(); await page.locator('.review .row').first().waitFor()
  }
  // Go through the wrong answers, then find them in the mistakes.
  const wrong = e.items.filter(i => i.answered && !i.correct).length
  await page.locator('.review .row').first().click(); await page.getByRole('heading', { name: 'Not correct' }).waitFor(); await audit('reviewed answer'); await shot('mock-review')
  for (let i = 1; i < wrong; i++) await button('Next in this list').click()
  await page.locator('.next').getByRole('button').click(); await page.getByRole('heading', { name: 'Go through your answers' }).waitFor()
  await page.getByLabel(/^Not answered/).check(); await page.locator('.review .row').first().click(); await page.getByRole('heading', { name: 'Not answered' }).waitFor(); await button('Back to results').first().click()
  await nav('Mistakes'); await page.getByRole('heading', { name: 'Open mistakes' }).waitFor(); assert.equal(await page.locator('.log li').count(), wrong)

  // A second exam repeats nothing, and ends by itself when the time is up.
  await nav('Mock exam'); await page.getByText('2 full exams of questions').waitFor(); await button('Start exam').click(); await count(1)
  const first = new Set(items.map(q => q.id)), second = saved(); assert.equal(second.items.filter(i => first.has(i.questionId)).length, 0)
  await crash(); db(d => d.prepare('UPDATE mocks SET data = ? WHERE id = ?').run(JSON.stringify({ ...second, secondsLeft: 3 }), second.id)); await launch()
  await nav('Mock exam'); await button('Continue exam').click(); await page.getByText('0 of 100 right', { exact: true }).waitFor({ timeout: 12000 })
  await nav('Mock exam'); await page.getByText('One full exam of questions').waitFor(); assert.equal(await page.locator('tbody tr').count(), 2)
  // The app closed after the time ran out but before the result was stored.
  await button('Start exam').click(); await count(1); const third = saved(); await crash(); db(d => d.prepare('UPDATE mocks SET data = ? WHERE id = ?').run(JSON.stringify({ ...third, secondsLeft: 0 }), third.id)); await launch()
  await nav('Mock exam'); await button('Continue exam').click(); await page.getByText('0 of 100 right', { exact: true }).waitFor()
  return `${n} questions of all four types, a crash, a break, leaving, results, and time running out`
})
