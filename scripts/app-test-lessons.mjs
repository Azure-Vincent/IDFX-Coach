// The nine-part lesson: glossary words, simpler text, second example, hints, the confused flag, and a later check that opens on another day.
// Usage: node scripts/app-test-lessons.mjs [path to packaged app]
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { app, audit, content, data, launch, nav, page, run, shot, shots, tabTo } from './app-driver.mjs'

const questions = content('questions'), byStem = new Map(questions.map(q => [q.stem, q]))
// The first lesson that builds on another one, so that the way back can be tested
const lesson = content('lessons').find(l => l.bigIdea && l.status === 'verified' && l.prerequisites.length)
const button = name => page.getByRole('button', { name })
const full = async name => { if (shots) { await page.screenshot({ path: join(shots, `${name}.png`), fullPage: true }) } }

async function check(right) {
  for (let i = 0; i < 3; i++) {
    const q = byStem.get(await page.locator('.stem').textContent())
    if (right) await shot(q.id)
    if (q.type === 'multiple_choice') await page.locator('.option', { hasText: q.options.find(o => (o.id === q.answer.optionId) === right).text }).click()
    else if (q.type === 'fill_blank') await page.locator('#fill').fill(String(q.answer.value + (right ? 0 : 7)))
    else if (q.type === 'hot_spot') await page.getByRole('button', { name: q.exhibit.targets.find(t => (t.id === q.answer.targetId) === right).label, exact: true }).click()
    else {
      const at = Object.entries(q.answer.placements)
      if (!right) [at[0][1], at[1][1]] = [at[1][1], at[0][1]]
      for (const [token, target] of at) {
        await page.locator('.token').nth(q.exhibit.tokens.findIndex(t => t.id === token)).click()
        await page.locator('.pan .zone').nth(q.exhibit.targets.findIndex(t => t.id === target)).click()
      }
    }
    await page.getByRole('radio', { name: 'Certain', exact: true }).check()
    await button('Submit answer').click()
    await page.getByRole('heading', { name: right ? 'Correct' : 'Not correct', exact: true }).waitFor()
    await button(i < 2 ? 'Next question' : 'Finish session').click()
  }
  await button('Back to lesson').click(); await page.getByRole('heading', { name: lesson.title, level: 1 }).waitFor()
}
/** Moves every answer one day into the past, as if the learner came back tomorrow. */
async function tomorrow() {
  await app.close()
  const db = new DatabaseSync(join(data, 'progress.db'))
  db.exec("UPDATE attempts SET day = date(day, '-1 day')"); db.close()
  await launch()
}
const open = async () => { await nav('Lessons'); await page.getByRole('button', { name: lesson.title, exact: true }).click(); await page.getByRole('heading', { name: lesson.title, level: 1 }).waitFor() }

await run('Lesson test', async () => {
  assert.ok(lesson, 'a verified nine-part lesson exists')
  await page.evaluate(() => window.scrollTo(0, 0)); await open()
  await audit('lesson'); await shot('lesson-top'); await full('lesson-full')

  // Definitions: by keyboard, Escape, mouse and click
  const word = page.locator('.term').first(), tip = page.locator('.definition').first()
  await tabTo(word); assert.ok(await tip.isVisible(), 'focus shows the definition'); await audit('definition')
  await shot('definition')
  await page.keyboard.press('Escape'); assert.ok(!await tip.isVisible(), 'Escape closes it')
  await page.locator('h1').click(); await word.hover(); assert.ok(await tip.isVisible(), 'hover shows it')
  await tip.hover(); await page.waitForTimeout(300); assert.ok(await tip.isVisible(), 'the pointer can move onto it')
  await page.locator('h1').hover(); await tip.waitFor({ state: 'hidden' })
  await word.click(); assert.ok(await tip.isVisible(), 'a click or tap shows it'); await page.locator('h1').click(); await tip.waitFor({ state: 'hidden' })
  assert.ok(await word.evaluate(e => document.getElementById(e.getAttribute('aria-describedby')).textContent.length > 20), 'screen readers get it')

  await button('Explain it more simply').click(); await page.getByRole('heading', { name: 'In simpler terms' }).waitFor()
  await button('Show another example').click(); await page.getByRole('heading', { name: 'Another example' }).waitFor()
  for (let i = 1; i <= lesson.tryIt.hints.length; i++) { await button(`Show hint ${i} of`).click(); await page.getByText(`Hint ${i}.`).waitFor() }
  await button('Show the full solution').click(); await page.getByRole('heading', { name: 'Solution' }).waitFor()
  await button('Still confused').click(); await button('Clear the flag').waitFor(); await page.getByText('Go back to').first().waitFor()
  await page.locator('h1').click(); await audit('lesson opened'); await full('lesson-opened')

  // A missed quick check, then a passed one
  await button('Take the 3-question check').click(); await check(false); await page.getByText('0 of 3 right so far').waitFor()
  await button('Take the 3-question check').click(); await check(true); await page.getByText('A new check opens on').waitFor()
  assert.equal(await button('Take the later check').count(), 0, 'no later check on the same day')
  await nav('Lessons'); await page.getByText('Check again from').waitFor(); await page.getByText('Still confused').waitFor(); await audit('lessons'); await shot('lessons')

  // The next day: a miss moves it on again, and a pass finishes it
  await tomorrow()
  await button('1 later check ready').waitFor(); await audit('today'); await shot('today'); await button('1 later check ready').click()
  await button('Take the later check').click(); await check(false); await page.getByText('A new check opens on').waitFor()
  await tomorrow(); await open()
  await button('Take the later check').click(); await check(true); await page.getByText('You have learned this lesson').waitFor()
  await app.close(); await launch(); await nav('Lessons'); await page.getByText('Learned', { exact: true }).waitFor()
  await open(); await button('Clear the flag').click(); await button('Still confused').waitFor()

  // Dark, narrow and large
  await nav('Settings'); await page.getByRole('radio', { name: 'Dark' }).check()
  await open(); await audit('lesson dark'); await full('lesson-dark')
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(480, 820))
  for (let i = 0; i < 6; i++) await page.keyboard.press('Control+=')
  await audit('lesson dark, narrow, large'); const last = page.locator('.term').last(); await last.click(); await audit('definition narrow'); await shot('definition-narrow')
  return 'definitions, simpler text, examples, hints, flag, quick check, and a later check on another day'
})
