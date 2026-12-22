// Validates every lesson-bank file. Usage: node scripts/check-content.mjs [text to match in file names]
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import Ajv from 'ajv/dist/2020.js'
import formats from 'ajv-formats'

const read = f => JSON.parse(readFileSync(f, 'utf8'))
const only = process.argv[2] ?? ''
const ajv = new Ajv({ allErrors: true, strict: false }); formats.default(ajv)
const qs = read('schemas/question.schema.json'), vs = read('schemas/vignette.schema.json')
vs.properties.exhibit.$ref = "question.schema.json#/$defs/exhibit"
const okQuestion = ajv.compile(qs), okVignette = ajv.compile(vs)
const exam = read('config/exam.json')
const tasks = new Map(exam.areas.flatMap(a => a.tasks.map(t => [t.id, a.id])))
const errors = [], warnings = []
const load = dir => readdirSync(`content/${dir}`).filter(f => f.endsWith('.json')).flatMap(f => read(`content/${dir}/${f}`).map(x => ({ x, f })))
const questions = load('questions'), vignettes = load('vignettes')
const ids = new Set()
const words = s => s.split(/\s+/).length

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
// Across the bank, the right answer should not usually be the longest option.
const mc = questions.map(q => q.x).filter(q => q.type === 'multiple_choice' && q.options)
const longest = mc.filter(q => { const r = q.options.find(o => o.id === q.answer.optionId); return q.options.every(o => o === r || o.text.length < r.text.length) }).length
if (mc.length >= 10 && longest / mc.length > 0.4) warnings.push(`right answer is the longest option in ${longest} of ${mc.length} multiple choice questions`)

const count = key => Object.entries(Object.groupBy(questions.map(q => q.x), key)).map(([k, v]) => `${k} ${v.length}`).join(', ')
console.log(`${questions.length} questions, ${vignettes.length} vignettes`)
console.log(`Area: ${count(q => q.area)}\nType: ${count(q => q.vignetteId ? 'vignette' : q.type)}\nStatus: ${count(q => q.status)}`)
warnings.forEach(w => console.log('WARN ', w)); errors.forEach(e => console.log('ERROR', e))
process.exit(errors.length ? 1 : 0)
