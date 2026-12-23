// Writes what a Beginner reviewer may see of a nine-part lesson, with the answers in a separate folder.
// node scripts/review-packet.mjs L-EC.3.3 <folder outside the repository>   (DRAFT=folder of proposed glossary entries, as in check-content)
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
const [id, out] = process.argv.slice(2)
const all = d => readdirSync(`content/${d}`).filter(f => f.endsWith('.json')).flatMap(f => JSON.parse(readFileSync(`content/${d}/${f}`)))
const l = all('lessons').find(x => x.id === id), qs = new Map(all('questions').map(q => [q.id, q])), words = [...JSON.parse(readFileSync('content/glossary.json')), ...(process.env.DRAFT ? readdirSync(process.env.DRAFT).filter(f => f.endsWith('.json')).flatMap(f => JSON.parse(readFileSync(join(process.env.DRAFT, f)))) : [])]
if (!l?.bigIdea || !out) { console.error('Give the id of a nine-part lesson and a folder'); process.exit(1) }
const inSentence = t => /[A-Z]/.test(t.replace(/\s*\(.*\)/, '').slice(1)) ? t.replace(/\s*\(.*\)/, '') : t.replace(/\s*\(.*\)/, '').toLowerCase()
const used = new Set(), plain = t => t.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, w, shown) => { used.add(w); return shown ?? inSentence(words.find(x => x.id === w).term) })
const example = e => `${e.situation}\n\n${e.steps.map((s, i) => `${i + 1}. ${s.do} Why: ${s.why}`).join('\n')}\n\nResult: ${e.result}`
const x = l.exam
let text = `# ${l.title}\n\n## Why it matters\n${l.why}\n\n## The big idea\n${l.bigIdea}\n\n## Explanation\n${l.explain.map(p => `### ${p.heading}\n${p.markdown}`).join('\n\n')}\n\n${l.picture ? `## Picture it\nSee picture.png. ${l.picture.caption}\n\n` : ''}## Worked example\n${example(l.example)}\n\n## Now you try\n${l.tryIt.problem}\n\n## On the exam\n${x.tested}\n\nClue words:\n${x.clues.map(c => `- ${c}`).join('\n')}\n\nCommon trap: ${x.trap}\n\nMemorize: ${x.memorize}\n\nLook up: ${x.lookUp}\n\n## Remember this\n${l.takeaways.map(c => `- ${c}`).join('\n')}\n\n## Button: Explain it more simply\n${l.simpler}\n\n## Button: Show another example\n${example(l.another)}\n${l.editionNote ? `\n## Edition note\n${l.editionNote}\n` : ''}`
text = plain(text); text += `\n## Definitions shown on tap\n${[...used].map(w => { const g = words.find(y => y.id === w); return `- ${g.term}: ${g.meaning}` }).join('\n')}\n`
const ask = q => `## ${q.id} (${q.type})\n${q.stem}\n${(q.options ?? []).map(o => `  ${o.id}. ${o.text}`).join('\n')}${q.type === 'fill_blank' ? `\nAnswer unit: ${q.answer.unit ?? 'none'}` : ''}${q.exhibit ? `\nDrawing: ${q.id}.png` : ''}${q.exhibit?.tokens ? `\nItems to place: ${q.exhibit.tokens.map(t => t.label).join('; ')}` : ''}${q.exhibit?.targets ? `\nPlaces: ${q.exhibit.targets.map(t => t.label).join('; ')}` : ''}\n`
const key = q => `## ${q.id}\nKey: ${JSON.stringify(q.answer)}\n${q.explanation}\n`
const get = ids => ids.map(i => qs.get(i))
rmSync(out, { recursive: true, force: true }); mkdirSync(join(out, 'beginner'), { recursive: true }); mkdirSync(join(out, 'answers'))
const save = (f, t) => writeFileSync(join(out, f), t)
save('beginner/1-lesson.md', text); save('beginner/2-quick-check.md', get(l.checkQuestionIds).map(ask).join('\n')); save('beginner/3-later-check.md', get(l.laterCheckIds).map(ask).join('\n'))
save('answers/solution.md', `# Hints\n${l.tryIt.hints.join('\n')}\n\n# Solution\n${l.tryIt.solution.join('\n')}\n${l.tryIt.answer}\n\n${get([...l.checkQuestionIds, ...l.laterCheckIds]).map(key).join('\n')}`)
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium' }), page = await browser.newPage({ viewport: { width: 1000, height: 900 } })
const draw = async (e, name) => {
  const pc = (v, of) => `${100 * v / of}%`
  const marks = (e.targets ?? []).map(({ id, shape: s }) => `<i style="left:${pc(s.x, e.width)};top:${pc(s.y, e.height)};width:${pc(s.w, e.width)};height:${pc(s.h, e.height)}"><b>${id}</b></i>`).join('')
  await page.setContent(`<style>body{margin:0}div{position:relative;width:1000px}svg{display:block;width:100%;height:auto}i{position:absolute;border:2px dashed #b04a1a;box-sizing:border-box;font:600 16px sans-serif}b{background:#fff;padding:2px 5px}</style><div>${readFileSync(`content/${e.file}`, 'utf8')}${marks}</div>`)
  await page.locator('div').screenshot({ path: join(out, 'beginner', name) })
}
if (l.picture) await draw(l.picture.exhibit, 'picture.png')
for (const q of get([...l.checkQuestionIds, ...l.laterCheckIds])) if (q.exhibit) await draw(q.exhibit, `${q.id}.png`)
await browser.close(); console.log(`Wrote ${out}`)
