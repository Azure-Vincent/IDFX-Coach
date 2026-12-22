// Faults: a locked progress file while running and at start, midnight, stray keys, focus, and a session finished but not closed.
// Usage: node scripts/app-test-faults.mjs [path to packaged app]
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { app, content, data, launch, nav, page, run } from './app-driver.mjs'

const byStem = new Map(content('questions').map(q => [q.stem, q]))
const button = name => page.getByRole('button', { name })
const wait = ms => new Promise(r => setTimeout(r, ms))
async function locked(work) {
  const db = new DatabaseSync(join(data, 'progress.db')); db.exec('BEGIN IMMEDIATE')
  try { return await work() } finally { db.exec('ROLLBACK'); db.close() }
}
/** Answers the open question. Wrong when it can be done simply. */
async function answer() {
  const q = byStem.get(await page.locator('.stem').textContent())
  if (q.type === 'multiple_choice') await page.locator('.option', { hasText: q.options.find(o => o.id !== q.answer.optionId).text }).click()
  else if (q.type === 'fill_blank') await page.locator('#fill').fill(String(q.answer.value + 7))
  else if (q.type === 'drag_place') for (const [i, t] of q.exhibit.tokens.entries()) {
    const right = q.exhibit.targets.findIndex(x => x.id === q.answer.placements[t.id])
    await page.locator('.token').nth(i).click(); await page.locator('.pan .zone').nth(right).click()
  }
  else await page.getByRole('listbox').or(page.locator('.zone, [data-zone]')).first().click()
  await page.getByRole('radio', { name: 'Certain', exact: true }).check()
  await button('Submit answer').click(); await page.locator('.feedback').waitFor()
}

await run('Fault test', async () => {
  // A setting that could not be saved is still saved later, even with a question open
  await nav('Weak spots'); await page.getByLabel('Number of questions').selectOption('5'); await button('Start session').click()
  await page.locator('.stem').waitFor(); await button('Save and leave').click()
  await locked(async () => {
    await nav('Settings'); await page.getByRole('radio', { name: 'Dark' }).check()
    await page.getByText('not saved yet').waitFor()
    await nav('Weak spots'); await button('Resume session').click(); await wait(2500)
    await page.getByText('not saved yet').waitFor()
  })
  await page.getByText('not saved yet').waitFor({ state: 'detached' })
  await app.close()

  // Starts with a saved session while another program holds the file
  await locked(() => launch())
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark', 'the setting was saved')

  // A finished session left by the menu is not offered again
  await nav('Weak spots'); await button('Resume session').click()
  for (;;) {
    await answer()
    const last = await button('Finish session').count()
    await button(last ? 'Finish session' : 'Next question').click()
    if (last) break
  }
  await nav('Weak spots'); await button('Start session').waitFor()
  assert.equal(await button('Resume session').count(), 0, 'a finished session is not in progress')

  // Mistakes left open past midnight become due when the learner returns
  await nav('Mistakes'); await page.getByText('None of these are due today').waitFor()
  await page.evaluate(() => {
    const Real = Date, ahead = 86_400_000
    globalThis.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(Real.now() + ahead) } static now() { return Real.now() + ahead } }
    window.dispatchEvent(new Event('focus'))
  })
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent === 'Re-test due questions' && !b.disabled))
  await app.close(); await launch()

  // Number keys rate a card only from the card itself
  await nav('Flashcards'); await button('Show answer').click()
  const front = await page.locator('.front').textContent()
  await page.getByRole('navigation').getByRole('button', { name: 'Settings' }).focus(); await page.keyboard.press('4'); await wait(400)
  assert.equal(await page.locator('.front').textContent(), front, 'a stray key does not rate the card')

  // Clearing the schedule keeps keyboard focus
  await nav('Today')
  await page.getByLabel('Test date').fill(`${new Date().getFullYear() + 1}-12-01`); await page.getByLabel('Study hours per week').fill('6'); await button('Save schedule').click()
  await page.getByText('Change test date or hours').click()
  await page.getByLabel('Test date').fill(''); await button('Save schedule').click()
  await page.getByRole('heading', { name: 'Your plan' }).waitFor()
  await page.waitForFunction(() => document.activeElement?.textContent === 'Your plan')
  return 'locked file, midnight, stray keys, focus and finished sessions'
})
