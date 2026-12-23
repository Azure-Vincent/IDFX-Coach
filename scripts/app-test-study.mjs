// Study features: schedule, lesson and its check, mistake cause, flashcards, weak spots, and that all of it survives a restart.
// Usage: node scripts/app-test-study.mjs [path to packaged app]
import assert from 'node:assert/strict'
import { app, audit, content, launch, nav, page, run, shot, option } from './app-driver.mjs'

const questions = content('questions'), byStem = new Map(questions.map(q => [q.stem, q]))
const lesson = content('lessons').find(l => l.status === 'verified' && l.checkQuestionIds.every(id => questions.some(q => q.id === id && q.status === 'verified' && ['multiple_choice', 'fill_blank'].includes(q.type))))
const cards = content('flashcards').filter(c => c.status === 'verified')
const button = name => page.getByRole('button', { name })

async function answer(right) {
  const q = byStem.get(await page.locator('.stem').textContent())
  if (q.type === 'multiple_choice') {
    const o = right ? q.options.find(o => o.id === q.answer.optionId) : q.options.find(o => o.id !== q.answer.optionId)
    await option(o.text).click()
  } else if (q.type === 'fill_blank') await page.locator('#fill').fill(String(q.answer.value + (right ? 0 : 7)))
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
  return q
}

await run('Study test', async () => {
  assert.ok(lesson, 'a verified lesson exists')
  await audit('today first run'); await shot('today-first')
  const d = new Date(Date.now() + 60 * 86_400_000)
  await page.getByLabel('Test date').fill(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)
  await page.getByLabel('Study hours per week').fill('6')
  await button('Save schedule').click()
  await page.getByRole('heading', { name: 'This week' }).waitFor()
  await audit('today with plan'); await shot('today-plan')

  await nav('Lessons'); await audit('lessons'); await shot('lessons')
  await button(lesson.title).click()
  await page.getByRole('heading', { name: lesson.title, level: 1 }).waitFor()
  await audit('lesson'); await shot('lesson')
  // The guidebook button explains itself when no PDF is linked
  await page.getByText('Sources and pages to read').click()
  await page.getByRole('button', { name: /Open my PDF/ }).first().click()
  await page.getByText('Link your guidebook PDF in Settings first.').waitFor()
  await button('Mark as read').click(); await button('Mark as unread').waitFor()

  await button('Take the 3-question check').click()
  const missed = await answer(false)
  // The choice shows only once it is saved
  await page.getByRole('radio', { name: 'Misread' }).click(); await page.getByRole('radio', { name: 'Misread', checked: true }).waitFor()
  await audit('cause picker'); await shot('cause')
  await button('Next question').click(); await answer(true); await button('Next question').click(); await answer(true)
  await button('Finish session').click(); await page.getByText('2 of 3 correct').waitFor()
  await button('Back to lesson').click(); await page.getByRole('heading', { name: lesson.title, level: 1 }).waitFor()

  await nav('Mistakes')
  await page.getByText(missed.stem).waitFor()
  assert.equal(await page.locator(`#cause-${missed.id}`).inputValue(), 'misread', 'the cause is in the log')
  await page.getByText('Right on 0 of 3 days').waitFor()
  await audit('mistakes'); await shot('mistakes')

  await nav('Flashcards')
  await page.waitForFunction(() => document.activeElement?.tagName === 'MAIN')
  for (const key of ['3', '1']) {
    const front = await page.locator('.front').textContent()
    assert.ok(cards.some(c => c.front === front), 'only verified cards appear')
    await page.keyboard.press('Space'); await page.locator('.answer').waitFor()
    if (key === '3') { await audit('flashcard'); await shot('flashcard') }
    await page.keyboard.press(key)
    await page.waitForFunction(f => document.querySelector('.front')?.textContent !== f, front)
  }

  await nav('Weak spots'); await audit('weak spots'); await shot('weak')
  await page.getByRole('button', { name: /^Start/ }).click()
  assert.equal(byStem.get(await page.locator('.stem').textContent()).status, 'verified', 'weak spots uses verified questions')
  await button('Save and leave').click(); await button('Resume session').waitFor()

  // The diagnostic: 30 questions in exam proportion, stopped and resumed, then a result for each area
  await nav('Today'); await button('Start diagnostic').click()
  const asked = []
  for (let n = 0; n < 30; n++) {
    asked.push(await answer(n % 2 === 0))
    if (n === 4) { await button('Save and leave').click(); await page.getByText('5 of 30 diagnostic questions answered').waitFor(); await button('Resume diagnostic').click() }
    await button(n < 29 ? 'Next question' : 'Finish session').click()
  }
  assert.deepEqual(Object.entries(Object.groupBy(asked, q => q.area)).map(([a, l]) => `${a}${l.length}`).sort(), ['EC4', 'FF5', 'PD4', 'PR5', 'SC6', 'SP6'], 'the diagnostic follows the exam weights')
  assert.equal(new Set(asked.map(q => q.id)).size, 30); assert.ok(asked.every(q => q.status === 'verified' && q.pool !== 'mock'))
  await page.getByText('15 of 30 correct').waitFor(); await audit('diagnostic result'); await shot('diagnostic')
  await button('Done').click(); await page.getByRole('heading', { name: 'Today', level: 1 }).waitFor()
  assert.equal(await button('Start diagnostic').count(), 0, 'a finished diagnostic is not offered again')

  await app.close(); await launch()
  await page.getByText(/days until your test/).waitFor()
  await audit('today with history'); await shot('today-history')
  await nav('Mistakes'); assert.equal(await page.locator(`#cause-${missed.id}`).inputValue(), 'misread', 'the cause survives a restart')
  await nav('Weak spots'); await button('Resume session').waitFor()
  await nav('Lessons'); await button(lesson.title).click(); await button('Mark as unread').waitFor()
  return `diagnostic, lesson, check, mistake, ${cards.length} cards and weak spots, kept after a restart`
})
