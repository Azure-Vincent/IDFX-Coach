// Saves, restores and recovers progress in the real app, and sits a whole three-hour exam on a simulated clock.
// Usage: node scripts/app-test-backup.mjs [path to packaged app]
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { app, audit, content, data, launch, nav, option, page, run, shot } from './app-driver.mjs'

const bank = new Map(content('questions').map(q => [q.stem, q]))
const button = (name, exact = true) => page.getByRole('button', { name, exact })
const db = f => { const d = new DatabaseSync(join(data, 'progress.db'), { timeout: 5000 }); try { return f(d) } finally { d.close() } }
const answers = () => db(d => d.prepare('SELECT count(*) n FROM attempts').get().n)
const file = join(data, 'my backup é.idfxbackup')
/** The system's own file windows cannot be driven, so they give a fixed answer. */
const windows = (save, open) => app.evaluate(({ dialog }, [save, open]) => { dialog.showSaveDialog = async () => ({ canceled: !save, filePath: save ?? '' }); dialog.showOpenDialog = async () => ({ canceled: !open, filePaths: open ? [open] : [] }) }, [save, open])
async function practice(n) {
  await nav('Practice'); await page.getByRole('checkbox', { name: 'Multiple choice' }).check(); await page.locator('#count').selectOption('5'); await button('Start practice').click()
  for (let i = 0; i < n; i++) {
    const q = bank.get(await page.locator('.stem').textContent())
    await option(q.options.find(o => o.id === q.answer.optionId).text).click(); await page.getByRole('radio', { name: 'Certain', exact: true }).check()
    await button('Submit answer').click(); await page.locator('.feedback').waitFor()
    await button(i === 4 ? 'Finish session' : 'Next question').click()
  }
}
const theme = t => page.getByRole('radio', { name: t }).check()

await run('Backup and timing test', async () => {
  // Save
  await nav('Settings'); await theme('Dark'); await practice(3); await button('Save and leave').click()
  await nav('Settings'); await windows(file); await button('Save a backup').click(); await page.getByText(`Backup saved: ${file}`).waitFor(); assert.ok(existsSync(file))
  await audit('settings with backup'); await page.locator('#backup').scrollIntoViewIfNeeded(); await shot('backup')
  await windows(null, null); await button('Save a backup').click(); await button('Restore from a file').click(); assert.equal(await page.locator('dialog[open]').count(), 0, 'cancelling does nothing')
  await windows(join(data, 'no such folder', 'x.idfxbackup')); await button('Save a backup').click(); await page.getByText('The backup was not saved.').waitFor()

  // Go on, then restore: first a file that is no backup, then a restore that is cancelled, then a real one
  await nav('Practice'); await button('Resume session').click(); await page.getByText('Question 4 of 5').waitFor(); await button('Save and leave').click()
  await nav('Settings'); await theme('Light'); db(d => d.exec('DELETE FROM attempts WHERE id = 1')); assert.equal(answers(), 2)
  const junk = join(data, 'junk.idfxbackup'); writeFileSync(junk, 'not a backup'); await windows(null, junk); await button('Restore from a file').click(); await page.getByText('That file is not a complete IDFX Coach backup.').waitFor()
  await windows(null, file); await button('Restore from a file').click(); const ask = page.getByRole('dialog', { name: 'Replace your progress?' }); await ask.getByText('3 answers').waitFor(); await ask.getByText('2 answers').waitFor(); await audit('restore question'); await shot('restore')
  await button('Cancel').click(); assert.equal(answers(), 2, 'cancelling changes nothing')
  await button('Restore from a file').click(); await button('Replace my progress').click(); await page.getByText('Your backup is restored.').waitFor(); await audit('restored'); await shot('restored')
  assert.equal(answers(), 3); assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark', 'settings come back')
  await button('Dismiss').click(); await nav('Practice'); await button('Resume session').click(); await page.getByText('Question 4 of 5').waitFor(); await practiceOn()
  assert.equal(answers(), 4, 'the app goes on saving after a restore')
  // The replaced progress is one of the app's own copies
  await nav('Settings'); await page.getByLabel('Copies kept by the app').selectOption({ label: await page.locator('#own-backup option', { hasText: 'before a restore' }).textContent() }); await button('Restore this copy').click(); await ask.getByText('2 answers').waitFor(); await button('Cancel').click()

  // A daily copy, then a damaged progress file
  for (let i = 0; !readdirSync(join(data, 'backups')).some(f => f.startsWith('auto-')); i++) { assert.ok(i < 50, 'a daily copy is made'); await page.waitForTimeout(200) }
  await app.close(); writeFileSync(join(data, 'progress.db'), Buffer.alloc(40000, 7)); await launch()
  await page.getByText('Your progress file was damaged').waitFor(); await audit('recovered'); await shot('recovered'); assert.ok(answers() > 0)
  await app.close(); await launch(); assert.equal(await page.getByText('Your progress file was damaged').count(), 0, 'said once'); assert.ok(readdirSync(data).some(f => f.startsWith('progress-damaged-')))

  // Three hours, second by second. The page's clock is simulated, so this takes moments.
  await page.clock.install(); await page.reload(); await nav('Mock exam'); await button('Start exam').click(); await page.getByText('Question 1 of 115', { exact: true }).waitFor()
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000)) // otherwise real time runs on as well, and a slow machine is seconds off
  const shown = async () => { const [h, m, s] = (await page.locator('.sitting .time, .page .time').first().textContent()).split(' ')[0].split(':').map(Number); return h * 3600 + m * 60 + s }
  const exam = () => db(d => JSON.parse(d.prepare('SELECT data FROM mocks ORDER BY saved_at DESC LIMIT 1').get().data))
  const near = async (want, why) => { const x = await shown(); assert.ok(Math.abs(x - want) <= 2, `${why}: ${x} seconds left, not ${want}`) }
  await near(10800, 'start'); await page.clock.runFor(60_000); await near(10740, 'a minute')
  await button('Next').click(); await page.clock.runFor(90_000); await near(10650, 'a minute and a half')
  await page.clock.fastForward(3_600_000); await near(10650, 'an hour asleep does not count')
  await button('Take a break').click(); await button('Start break').click(); await page.clock.runFor(600_000); await near(10050, 'a break counts'); await button('End break').click()
  const said = page.locator('[role=status]').filter({ hasText: 'left' })
  await page.clock.runFor(8_240_000); await near(1810, 'before the half hour'); assert.equal(await said.count(), 0); await page.clock.runFor(15_000); await said.filter({ hasText: '30 minutes left' }).waitFor({ state: 'attached' })
  await page.clock.runFor(1_485_000); await near(310, 'before five minutes'); await page.clock.runFor(15_000); await said.filter({ hasText: '5 minutes left' }).waitFor({ state: 'attached' })
  await page.clock.runFor(290_000); assert.equal(await page.getByText(/of 100 right/).count(), 0, 'not over early'); await page.clock.runFor(10_000); await page.getByText('0 of 100 right', { exact: true }).waitFor()
  const e = exam(), spent = e.items.reduce((n, i) => n + i.seconds, 0); assert.equal(e.secondsLeft, 0); assert.ok(e.finishedAt); assert.ok(Math.abs(spent - 10200) <= 3, `${spent} seconds on questions, and 600 on a break`)
  return 'backup saved, refused, cancelled and restored, a damaged file recovered, and three hours timed'

  async function practiceOn() { const q = bank.get(await page.locator('.stem').textContent()); await option(q.options.find(o => o.id === q.answer.optionId).text).click(); await page.getByRole('radio', { name: 'Certain', exact: true }).check(); await button('Submit answer').click(); await page.locator('.feedback').waitFor() }
})
