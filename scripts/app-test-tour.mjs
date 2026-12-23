// Opens every nine-part lesson and tries every glossary word, link, button and picture in it.
// Usage: node scripts/app-test-tour.mjs [path to packaged app]
import assert from 'node:assert/strict'
import { audit, content, nav, page, problems, run } from './app-driver.mjs'

const lessons = content('lessons').filter(l => l.bigIdea && l.status !== 'retired'), byId = new Map(content('lessons').map(l => [l.id, l]))
const exact = name => page.getByRole('button', { name, exact: true })
const heading = l => page.getByRole('heading', { name: l.title, level: 1, exact: true })

await run('Tour', async () => {
  let words = 0, links = 0
  for (const l of lessons) {
    const bad = m => problems.push(`${l.id}: ${m}`)
    await nav('Lessons'); await exact(l.title).click(); await heading(l).waitFor()
    // Open everything that starts closed
    await exact('Explain it more simply').click(); await exact('Show another example').click()
    for (let i = 1; i <= l.tryIt.hints.length; i++) await page.getByRole('button', { name: `Show hint ${i} of` }).click()
    await exact('Show the full solution').click(); await exact('Still confused').click(); await page.getByText('Sources and pages to read').click()
    // Every glossary word opens its own definition, inside the window
    const seen = await page.evaluate(async () => {
      const out = []
      for (const b of document.querySelectorAll('.term')) {
        b.scrollIntoView({ block: 'center' }); b.focus()
        const d = document.getElementById(b.getAttribute('aria-describedby')), r = d.getBoundingClientRect()
        out.push({ word: b.textContent, open: d.matches(':popover-open'), text: d.textContent, fits: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight })
        b.blur()
      }
      return out
    })
    words += seen.length
    for (const s of seen) if (!s.open || !s.fits || s.text.length < 20 || (l.status === 'verified' && s.text.includes('not been checked'))) bad(`definition of "${s.word}" ${JSON.stringify(s)}`)
    const page_ = await page.evaluate(() => ({ text: document.querySelector('.page').innerText, images: [...document.images].map(i => i.complete && i.naturalWidth > 0) }))
    if (/\[\[|\]\]|\*\*|undefined|\bL-[A-Z]{2}\.\d/.test(page_.text)) bad(`raw text: ${page_.text.match(/.{0,30}(\[\[|\]\]|\*\*|undefined|\bL-[A-Z]{2}\.\d).{0,30}/)[0]}`)
    if (l.picture && !page_.images.length || page_.images.includes(false)) bad('a picture did not load')
    if (l.status !== 'verified' && !page_.text.includes('Unverified.')) bad('held lesson is not marked')
    if (await page.getByRole('button', { name: 'Take the 3-question check' }).count() !== (l.status === 'verified' ? 1 : 0)) bad('check button')
    await page.locator('h1').click(); await audit(l.id)
    // Every earlier lesson can be reached from the flag
    for (const p of l.prerequisites) {
      const to = byId.get(p.lessonId); if (!to || to.status === 'retired') { bad(`prerequisite ${p.lessonId}`); continue }
      await page.locator('.confused').getByRole('button', { name: to.title, exact: true }).click(); await heading(to).waitFor(); links++
      await nav('Lessons'); await exact(l.title).click(); await heading(l).waitFor()
    }
    await exact('Clear the flag').click()
  }
  assert.ok(lessons.length)
  return `${lessons.length} lessons, ${words} glossary words, ${links} links back`
})
