// Validates every lesson-bank file. Usage: node scripts/check-content.mjs [text to match in file names]
// While lessons are being drafted, set DRAFT=folder of proposed glossary entries (*.json). Lessons not written yet then only warn.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import Ajv from 'ajv/dist/2020.js'
import formats from 'ajv-formats'

const read = f => JSON.parse(readFileSync(f, 'utf8'))
const only = process.argv[2] ?? ''
const ajv = new Ajv({ allErrors: true, strict: false }); formats.default(ajv)
const qs = read('schemas/question.schema.json'), vs = read('schemas/vignette.schema.json')
vs.properties.exhibit.$ref = "question.schema.json#/$defs/exhibit"
const okQuestion = ajv.compile(qs), okVignette = ajv.compile(vs), okLesson = ajv.compile(read('schemas/lesson.schema.json')), okCard = ajv.compile(read('schemas/flashcard.schema.json')), okGuided = ajv.compile(read('schemas/guided-lesson.schema.json')), okTerm = ajv.compile(read('schemas/glossary.schema.json'))
const exam = read('config/exam.json')
const tasks = new Map(exam.areas.flatMap(a => a.tasks.map(t => [t.id, a.id])))
const errors = [], warnings = []
const load = dir => readdirSync(`content/${dir}`).filter(f => f.endsWith('.json')).flatMap(f => read(`content/${dir}/${f}`).map(x => ({ x, f })))
const questions = load('questions'), vignettes = load('vignettes'), lessons = load('lessons'), cards = load('flashcards')
const ids = new Set()
const words = s => s.split(/\s+/).length
const strings = x => typeof x === 'string' ? [x] : Object.values(x).flatMap(strings)

function exhibit(id, e, err) {
  if (!e) return
  const file = `content/${e.file}`
  if (!existsSync(file)) return err(`missing ${file}`)
  const svg = readFileSync(file, 'utf8')
  if (!svg.includes(`viewBox="0 0 ${e.width} ${e.height}"`)) err(`viewBox must be 0 0 ${e.width} ${e.height}`)
  if (/<script|<image|<foreignObject|href=|on\w+=/i.test(svg)) err('SVG may not contain scripts, links or images')
  const ts = e.targets ?? []
  if (new Set(ts.map(t => t.id)).size !== ts.length) err('duplicate target id')
  ts.forEach((t, i) => {
    const s = t.shape
    if (s.x < 0 || s.y < 0 || s.x + s.w > e.width || s.y + s.h > e.height) err(`target ${t.id} is outside the drawing`)
    if (s.w * 544 / e.width < 24 || s.h * 544 / e.width < 24) err(`target ${t.id} is smaller than 24 px on screen`)
    for (const o of ts.slice(i + 1).map(o => o.shape)) if (s.x < o.x + o.w && o.x < s.x + s.w && s.y < o.y + o.h && o.y < s.y + s.h) err(`target ${t.id} overlaps another`)
  })
}

for (const { x: q, f } of questions) {
  const err = m => { if (f.includes(only)) errors.push(`${f} ${q.id}: ${m}`) }
  const warn = m => { if (f.includes(only)) warnings.push(`${f} ${q.id}: ${m}`) }
  if (ids.has(q.id)) err('duplicate id'); ids.add(q.id)
  if (!okQuestion(q)) { okQuestion.errors.forEach(e => err(`${e.instancePath} ${e.message}`)); continue }
  if (tasks.get(q.task) !== q.area || !q.id.startsWith(q.area)) err('area, task and id do not match')
  if (q.vignetteId && !vignettes.some(v => v.x.id === q.vignetteId)) err(`unknown vignette ${q.vignetteId}`)
  exhibit(q.id, q.exhibit, err)
  if (q.type === 'multiple_choice') {
    if (!q.options.some(o => o.id === q.answer.optionId)) err('answer is not an option')
    if (new Set(q.options.map(o => o.id)).size !== q.options.length) err('duplicate option id')
    if (q.options.some(o => /\b(all|none|both) of the above\b/i.test(o.text))) err('"of the above" option')
    const n = q.options.map(o => words(o.text)), right = words(q.options.find(o => o.id === q.answer.optionId)?.text ?? '')
    const others = q.options.filter(o => o.id !== q.answer.optionId).map(o => words(o.text))
    if (right > 4 && right > 1.35 * Math.max(...others)) warn('right answer is clearly the longest option')
    if (n.length && Math.max(...n) > 25) warn('an option is over 25 words')
  }
  if (q.type === 'hot_spot' && !q.exhibit.targets.some(t => t.id === q.answer.targetId)) err('answer is not a target')
  // The number on the drawing must be in the spoken name, for people who use a screen reader or voice control.
  if (q.type === 'hot_spot') for (const t of q.exhibit.targets) if (/^\d+$/.test(t.id) && !new RegExp(`\\b${t.id}\\b`).test(t.label)) err(`target ${t.id}: its label lacks the number`)
  if (q.type === 'drag_place') {
    const want = Object.entries(q.answer.placements)
    if (new Set(want.map(w => w[1])).size !== want.length) err('two items share a target')
    if (q.exhibit.tokens.length !== want.length || !q.exhibit.tokens.every(t => q.answer.placements[t.id])) err('every item needs exactly one place')
    if (!want.every(([, t]) => q.exhibit.targets.some(x => x.id === t))) err('unknown target in answer')
  }
}
for (const { x: v, f } of vignettes) {
  const err = m => { if (f.includes(only)) errors.push(`${f} ${v.id}: ${m}`) }
  if (ids.has(v.id)) err('duplicate id'); ids.add(v.id)
  if (!okVignette(v)) { okVignette.errors.forEach(e => err(`${e.instancePath} ${e.message}`)); continue }
  exhibit(v.id, v.exhibit, err)
  const n = questions.filter(q => q.x.vignetteId === v.id).length
  if (n < exam.vignettes.questionsEach[0] || n > exam.vignettes.questionsEach[1]) err(`has ${n} questions, needs 3 to 5`)
}
const draft = process.env.DRAFT
const byId = new Map(questions.map(q => [q.x.id, q.x])), usedChecks = new Set()
const glossary = new Map(read('content/glossary.json').map(t => [t.id, t]))
for (const t of read('content/glossary.json')) {
  if (!okTerm(t)) okTerm.errors.forEach(e => errors.push(`glossary ${t.id}: ${e.instancePath} ${e.message}`))
  if (glossary.get(t.id) !== undefined && [...glossary.values()].filter(x => x.term === t.term).length > 1) errors.push(`glossary ${t.id}: two entries for "${t.term}"`)
}
if (glossary.size !== read('content/glossary.json').length) errors.push('glossary: duplicate id')
if (draft) for (const f of readdirSync(draft).filter(f => f.endsWith('.json'))) for (const t of read(`${draft}/${f}`)) {
  if (f.includes(only) && !okTerm(t)) okTerm.errors.forEach(e => errors.push(`${f} ${t.id}: ${e.instancePath} ${e.message}`))
  if (f.includes(only) && glossary.has(t.id)) errors.push(`${f} ${t.id}: already in the glossary or proposed in another file`)
  glossary.set(t.id, t)
}
for (const { x: l, f } of lessons) {
  const err = m => { if (f.includes(only)) errors.push(`${f} ${l.id}: ${m}`) }
  const warn = m => { if (f.includes(only)) warnings.push(`${f} ${l.id}: ${m}`) }
  const guided = 'bigIdea' in l, ok = guided ? okGuided : okLesson
  if (ids.has(l.id)) err('duplicate id'); ids.add(l.id)
  if (!ok(l)) { ok.errors.forEach(e => err(`${e.instancePath} ${e.message}`)); continue }
  if (tasks.get(l.task) !== l.area || (guided ? !l.id.startsWith(`L-${l.task}.`) : l.id !== `L-${l.task}`)) err('area, task and id do not match')
  exhibit(l.id, guided ? l.picture?.exhibit : l.diagram, err)
  const text = guided ? { why: l.why, explanation: l.explain.map(b => b.markdown).join('\n\n'), example: strings(l.example).join('\n'), another: strings(l.another).join('\n'), 'try it': strings(l.tryIt).join('\n'), exam: strings(l.exam).join('\n'), takeaways: l.takeaways.join('\n'), simpler: l.simpler }
    : Object.fromEntries(l.body.map(b => [b.heading, b.markdown]))
  for (const [part, t] of Object.entries(text)) if (/<[a-z/]|https?:|\]\(|^#|^\|/im.test(t)) err(`unsupported markdown in "${part}"`)
  const check = (id, pool) => {
    const q = byId.get(id)
    if (!q) err(`check question ${id} not found`)
    else if (q.pool !== pool || q.task !== l.task) err(`${id} is not a ${pool} question for ${l.task}`)
    else if (guided && l.status === 'verified' && q.status !== 'verified') err(`${id} is not verified`)
    if (usedChecks.has(id)) err(`${id} is used twice`); usedChecks.add(id)
    return q
  }
  const quick = l.checkQuestionIds.map(id => check(id, 'lesson_check'))
  if (!guided) continue
  l.laterCheckIds.forEach(id => check(id, 'later_check'))
  if (quick.every(Boolean)) {
    if (new Set(quick.map(q => q.type)).size < 2) err('the quick check needs at least two question types')
    if (['recall', 'apply', 'judge'].some(k => !quick.some(q => q.skill === k))) err('the quick check needs one recall, one apply and one judge question')
  }
  const linked = new Set(Object.values(text).flatMap(t => [...t.matchAll(/\[\[([^\]|]*)/g)].map(m => m[1])))
  for (const t of new Set([...linked, ...l.newTerms])) {
    if (!glossary.has(t)) err(`"${t}" is not in the glossary`)
    else if (l.status === 'verified' && glossary.get(t).status !== 'verified') err(`glossary entry "${t}" is not verified`)
  }
  for (const t of l.newTerms) if (!text.explanation.includes(`[[${t}`)) err(`new term "${t}" is not linked in the explanation`)
  for (const p of l.prerequisites) if (!lessons.some(x => x.x.id === p.lessonId)) (draft ? warn : err)(`unknown lesson ${p.lessonId}`)
  for (const [part, t] of Object.entries(text)) for (const m of t.matchAll(/(?:^|[.!?:]\s|^- |^\d+\. )\**\[\[([^\]|]*)\]\]/gm)) warn(`"${m[1]}" starts a sentence in "${part}": write [[${m[1]}|Shown with a capital]]`)
  const n = words(text.explanation)
  if (n > 520) warn(`explanation has ${n} words`)
  for (const s of Object.values(text).join('\n').split(/(?<=[.!?]"?)\s+|\n/)) if (words(s) > 28) warn(`long sentence: "${s.slice(0, 60)}"`)
}
for (const { x: c, f } of cards) {
  const err = m => { if (f.includes(only)) errors.push(`${f} ${c.id}: ${m}`) }
  if (ids.has(c.id)) err('duplicate id'); ids.add(c.id)
  if (!okCard(c)) { okCard.errors.forEach(e => err(`${e.instancePath} ${e.message}`)); continue }
  if (tasks.get(c.task) !== c.area || !c.id.startsWith(`FC-${c.task}-`)) err('area, task and id do not match')
}
// Code Lookup, Code Lab and the contents list they share
const books = read('content/code-outline.json'), hasSection = (book, id) => books.find(b => b.id === book)?.chapters.some(c => c.sections.some(s => s.id === id))
const okLookup = ajv.compile(read('schemas/lookup.schema.json')), okCase = ajv.compile(read('schemas/occupancy-case.schema.json'))
const lookups = load('lookup'), cases = read('content/occupancy-cases.json'), sections = new Set()
for (const { x: t, f } of lookups) {
  const err = m => { if (f.includes(only)) errors.push(`${f} ${t.id}: ${m}`) }
  if (ids.has(t.id)) err('duplicate id'); ids.add(t.id)
  if (!okLookup(t)) { okLookup.errors.forEach(e => err(`${e.instancePath} ${e.message}`)); continue }
  for (const x of [t, ...t.near]) if (!hasSection(x.book, x.section)) err(`${x.book} ${x.section} is not on the contents list`)
  if (t.near.some(n => n.book === t.book && n.section === t.section)) err('the right section is also listed as a near miss')
  if (sections.has(t.book + t.section)) err(`${t.book} ${t.section} is used twice`); sections.add(t.book + t.section)
  if (/\b(IBC|IRC|IPC|A117)|\bsection \d/i.test(t.prompt)) err('the prompt names a code or section')
}
for (const c of cases) {
  const err = m => { if ('occupancy-cases'.includes(only)) errors.push(`occupancy-cases ${c.id}: ${m}`) }
  if (ids.has(c.id)) err('duplicate id'); ids.add(c.id)
  if (!okCase(c)) { okCase.errors.forEach(e => err(`${e.instancePath} ${e.message}`)); continue }
  const tops = c.bands.slice(0, -1).map(b => b.upTo)
  if (c.bands.at(-1).upTo !== undefined || [c.number.min - 1, ...tops, c.number.max].some((x, i, l) => i && !(x > l[i - 1]))) err('bands must rise, stay inside the range, and end with one that has no upTo')
}
const lab = read('content/code-lab.json')
for (const s of lab.skills) {
  if (!lessons.some(l => l.x.id === s.lesson)) errors.push(`code-lab ${s.id}: unknown lesson ${s.lesson}`)
  for (const r of s.refs) if (!lab.refs[r]) errors.push(`code-lab ${s.id}: unknown reference ${r}`); else if (!lab.refs[r].confirmedOn) warnings.push(`code-lab ${s.id} stays locked: ${r} is not confirmed`)
}
for (const u of [...books.flatMap(b => [b.url, ...b.chapters.flatMap(c => c.url ?? [])])]) if (!u.startsWith('https://codes.iccsafe.org/content/')) errors.push(`code-outline: ${u} is not the publisher's viewer`)
if (!only) for (const [t] of tasks) if (!lessons.some(l => l.x.task === t)) warnings.push(`no lesson for ${t}`)
// Across the bank, the right answer should not usually be the longest option.
const mc = questions.map(q => q.x).filter(q => q.type === 'multiple_choice' && q.options)
const longest = mc.filter(q => { const r = q.options.find(o => o.id === q.answer.optionId); return q.options.every(o => o === r || o.text.length < r.text.length) }).length
if (mc.length >= 10 && longest / mc.length > 0.4) warnings.push(`right answer is the longest option in ${longest} of ${mc.length} multiple choice questions`)

const count = key => Object.entries(Object.groupBy(questions.map(q => q.x), key)).map(([k, v]) => `${k} ${v.length}`).join(', ')
console.log(`${questions.length} questions, ${vignettes.length} vignettes, ${lessons.length} lessons (${lessons.filter(l => l.x.status === 'verified').length} verified), ${cards.length} flashcards (${cards.filter(c => c.x.status === 'verified').length} verified)`)
console.log(`${lookups.length} lookup tasks (${lookups.filter(t => t.x.status === 'verified').length} verified), ${cases.length} occupancy cases (${cases.filter(c => c.status === 'verified').length} verified)`)
console.log(`Area: ${count(q => q.area)}\nType: ${count(q => q.vignetteId ? 'vignette' : q.type)}\nStatus: ${count(q => q.status)}`)
warnings.forEach(w => console.log('WARN ', w)); errors.forEach(e => console.log('ERROR', e))
process.exit(errors.length ? 1 : 0)
