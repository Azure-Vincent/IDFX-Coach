// Uses Code Lab, Code Lookup and Plan Reading in the real app: right and wrong answers, changed numbers, a timed round, links, and what is kept after a crash.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { app, audit, content, crash, launch, nav, page, run, shot, tabTo } from './app-driver.mjs'
import { problem } from '../src/core/lab.ts'

const read = f => JSON.parse(readFileSync(`content/${f}`, 'utf8'))
const lab = { data: read('code-lab.json'), cases: read('occupancy-cases.json') }, books = read('code-outline.json'), lookups = content('lookup')
const button = (name, exact = true) => page.getByRole('button', { name, exact })
const heading = name => page.getByRole('heading', { name, exact: true })

/** Reads the numbers on the screen, and works the problem out with the same tested functions. */
async function solve(skill) {
  const values = {}
  for (const f of await page.locator('[id^=given-]').all()) values[(await f.getAttribute('id')).slice(6)] = (await f.inputValue()).replaceAll(',', '')
  if (skill === 'occupancy') { const said = await page.locator('.lab-case').textContent(); values.case = lab.cases.find(c => c.text.replaceAll('{n}', Number(values.n).toLocaleString('en-US')) === said).id }
  return problem(lab, skill, values)
}
async function answer(p, wrong) {
  for (const [i, a] of p.asks.entries()) {
    const field = page.locator(`#ask-${a.id}`), miss = wrong && i === 0
    if (a.kind === 'choice') await field.selectOption(miss ? a.choices.find(c => c.id !== a.answer).id : a.answer)
    else await field.fill(String(miss ? a.answer + 7 : Math.round(a.answer * 100) / 100))
  }
}

await run('Code tools test', async () => {
  // Opening a link must reach the system browser and never the app's own network.
  await app.evaluate(({ shell }) => { globalThis.opened = []; shell.openExternal = async u => { globalThis.opened.push(u) } })

  await nav('Code Lab'); await heading('Code Lab').waitFor(); await audit('lab')
  for (const s of lab.data.skills) {
    await button(s.title, false).first().click(); await heading(s.title).waitFor()
    assert.ok(await button('Check').isDisabled(), 'nothing to check yet')
    for (const wrong of [false, true]) {
      await answer(await solve(s.id), wrong); await button('Check').click()
      await (wrong ? page.locator('.worked h2.bad') : heading('Correct')).waitFor()
      assert.ok(await page.locator('.worked li').count() >= 2, 'every step is shown')
      await audit(`lab ${s.id}`); await shot(`lab-${s.id}-${wrong ? 'wrong' : 'right'}`)
      await button('New numbers').click(); assert.equal(await page.locator('.worked').count(), 0)
    }
    assert.ok(await button(`${s.title} 1 of the last 2 right`).count() || (await page.locator('.lab-skills').textContent()).includes('1 of the last 2 right'))
  }
  // Every check has its own numbers. A number out of range cannot be used, and a changed number clears the steps.
  await button('Check a clearance', false).first().click(); await heading('Check a clearance').waitFor()
  for (const kind of ['turning', 'floor', 'corridor', 'apart', 'ceiling']) { await page.locator('#given-kind').selectOption(kind); await answer(await solve('clearance')); await button('Check').click(); await heading('Correct').waitFor() }
  await button('Find the occupant load', false).first().click(); await heading('Find the occupant load').waitFor()
  await page.getByLabel('What the space is for').selectOption('classroom'); await page.getByLabel('Whole floor area').fill('900'); await page.getByLabel('Closets and toilet rooms').fill('0'); await page.getByLabel('Occupant load', { exact: true }).fill('45')
  await page.keyboard.press('Enter'); await heading('Correct').waitFor(); await shot('lab-classroom')
  await page.getByLabel('Whole floor area').fill('12.5'); await page.getByText('Enter a whole number from').waitFor(); assert.equal(await page.locator('.worked').count(), 0); await audit('lab number out of range')
  await page.getByLabel('Whole floor area').fill('100000000'); assert.ok(await button('Check').isDisabled())
  await page.getByLabel('Whole floor area').fill('1,800'); await page.getByLabel('Occupant load', { exact: true }).fill('90'); await button('Check').click(); await heading('Correct').waitFor()
  await button('Calculator').click(); await page.getByRole('dialog', { name: 'Calculator' }).waitFor(); await audit('lab calculator'); await page.keyboard.press('Escape')
  await button('Read the lesson').click(); await page.getByRole('heading', { level: 1, name: /Occupant load/ }).waitFor()

  await nav('Code Lookup'); await heading('Code Lookup').waitFor(); await audit('lookup'); await shot('lookup-start')
  await button('Open in browser: IBC 2021').click()
  await page.getByLabel('Time for each').selectOption('30'); await button('Start round').click()
  for (let i = 0; i < 8; i++) {
    await page.getByText(`Task ${i + 1} of 8`, { exact: true }).waitFor()
    const said = await page.locator('h1.stem').textContent(), t = lookups.find(x => x.prompt === said), pick = i === 1 ? t.near[0] : t
    const book = books.find(b => b.id === pick.book), chapter = book.chapters.find(c => c.sections.some(s => s.id === pick.section)), section = chapter.sections.find(s => s.id === pick.section)
    if (i === 0) await audit('lookup task')
    if (i === 2) {
      // By keyboard only: Tab into each list, arrows to choose, Enter to check
      for (const [name, list, id] of [['book', books, book.id], ['chapter', book.chapters, chapter.id], ['section', chapter.sections, section.id]]) {
        await tabTo(page.locator(`input[name=${name}]`).first()); await page.keyboard.press('Space')
        for (let n = list.findIndex(x => x.id === id); n > 0; n--) await page.keyboard.press('ArrowDown')
      }
      await page.keyboard.press('Enter')
    } else {
      await page.locator('.shelf').nth(0).locator('label').nth(books.indexOf(book)).click()
      await page.locator('.shelf').nth(1).locator('label').nth(book.chapters.indexOf(chapter)).click()
      await page.locator('.shelf').nth(2).locator('label').nth(chapter.sections.indexOf(section)).click()
      if (i === 1) await shot('lookup-task')
      await button('Check').click()
    }
    if (i === 1) { await page.locator('.found h2.bad').waitFor(); await page.getByText('Your choice,').waitFor(); await audit('lookup wrong'); await shot('lookup-wrong') }
    else await heading('Found in time').waitFor()
    if (i === 0) { await audit('lookup right'); await page.locator('.found').getByRole('button', { name: /^Open .* in browser$/ }).click() }
    await (i === 7 ? button('See results') : button('Next task')).click()
  }
  await page.getByText('7 of 8 found, 7 within 30 seconds').waitFor(); await audit('lookup results'); await shot('lookup-results')
  const opened = await app.evaluate(() => globalThis.opened)
  assert.equal(opened.length, 2); opened.forEach(u => assert.match(u, /^https:\/\/codes\.iccsafe\.org\/content\//))

  await nav('Plan Reading'); await heading('Plan Reading').waitFor(); await audit('plan reading'); await shot('reading')
  await button('Practice symbols').click(); await page.getByText('Question 1 of 6', { exact: true }).waitFor(); await audit('reading question'); await shot('reading-question')
  await button('Save and leave').click(); await heading('Session in progress').waitFor(); await audit('reading in progress')

  await crash(); await launch()
  await nav('Plan Reading'); await button('Resume session').click(); await page.getByText('Question 1 of 6', { exact: true }).waitFor(); await button('Save and leave').click()
  await nav('Code Lookup'); await page.getByText('Of your last 8 tasks, 7 were found').waitFor()
  await nav('Code Lab'); await button('Classify the occupancy', false).first().getByText('1 of the last 2 right').waitFor()

  // Narrow window with large text, and the dark theme
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(480, 800))
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark' })
  for (const s of ['Code Lab', 'Plan Reading', 'Code Lookup']) { await nav(s); await heading(s).waitFor(); await audit(`${s} narrow and dark`); await shot(`narrow-${s.replace(' ', '-').toLowerCase()}`) }
  await button('Start round').click(); await page.locator('.shelf label').first().click(); await audit('lookup task narrow'); await shot('narrow-lookup-task')
  return 'five Code Lab skills right and wrong, own numbers, a timed lookup round by mouse and keyboard, publisher links, Plan Reading, crash and resume, narrow and dark'
})
