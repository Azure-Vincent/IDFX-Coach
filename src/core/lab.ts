import type { CodeRef, LabData, LabSkillId, OccupancyCase } from './types'

/** What the learner can change, by id. Numbers are kept as numbers and choices as their ids. */
export type Values = Record<string, string | number>
export interface Choice { id: string; label: string }
interface Base { id: string; label: string }
export type Given = Base & ({ kind: 'choice'; choices: Choice[] } | { kind: 'number'; unit?: string; min: number; max: number })
export type Ask = Base & ({ kind: 'choice'; choices: Choice[]; answer: string } | { kind: 'number'; unit: string; hint: string; answer: number; tolerance: number })
export interface Step { text: string; refs: CodeRef[] }
/** One worked problem. `asks` hold the right answers, so they are shown only after the learner's own. */
export interface Problem { situation: string; givens: Given[]; asks: Ask[]; steps: Step[]; note?: string }
export interface Lab { data: LabData; cases: OccupancyCase[] }

const GROUPS = ['A-1', 'A-2', 'A-3', 'A-4', 'A-5', 'B', 'E', 'F-1', 'F-2', 'H', 'I-1', 'I-2', 'I-3', 'I-4', 'M', 'R-1', 'R-2', 'R-3', 'R-4', 'S-1', 'S-2', 'U']
const YES_NO: Choice[] = [{ id: 'yes', label: 'Yes' }, { id: 'no', label: 'No' }]
const AGE: Choice[] = [{ id: 'new', label: 'New' }, { id: 'old', label: 'Existing' }]
export const CLASSES: Choice[] = [{ id: 'A', label: 'Class A' }, { id: 'B', label: 'Class B' }, { id: 'C', label: 'Class C' }]
const PLACES: Choice[] = [{ id: '0', label: 'Exit stair' }, { id: '1', label: 'Corridor' }, { id: '2', label: 'Room' }]

const n = (x: number) => (Math.round(x * 100) / 100).toLocaleString('en-US')
/** Binary fractions make 0.2 x 220 come out a hair over 44. */
const tidy = (x: number) => Math.round(x * 1e6) / 1e6
const num = (v: Values, id: string) => Number(v[id])

/** The skills that may be used: every value they rely on was confirmed in the exam's edition. */
export function openSkills({ data, cases }: Lab): LabSkillId[] {
  return data.skills.filter(s => s.id === 'occupancy' ? usable(cases).length > 0 : s.refs.length > 0 && s.refs.every(r => data.refs[r]?.confirmedOn)).map(s => s.id)
}
const usable = (cases: OccupancyCase[]) => cases.filter(c => c.status === 'verified' && c.bands.every(b => b.codeRefs.every(r => r.confirmedOn)))

export function problem(lab: Lab, skill: LabSkillId, v: Values): Problem {
  const { refs } = lab.data, step = (text: string, ...ids: string[]): Step => ({ text, refs: ids.map(i => refs[i]!) })
  if (skill === 'occupancy') return occupancy(lab.cases, v)
  if (skill === 'load') return load(lab.data, v, step)
  if (skill === 'egress') return egress(lab.data, v, step)
  if (skill === 'clearance') return clearance(lab.data, v, step)
  return finish(lab.data, v, step)
}
type MakeStep = (text: string, ...ids: string[]) => Step

function occupancy(cases: OccupancyCase[], v: Values): Problem {
  const c = cases.find(x => x.id === v.case)!, band = c.bands.find(b => b.upTo === undefined || num(v, 'n') <= b.upTo)!, fill = (t: string) => t.replaceAll('{n}', n(num(v, 'n')))
  return {
    situation: fill(c.text),
    givens: [{ id: 'n', label: c.number.label, kind: 'number', min: c.number.min, max: c.number.max }],
    asks: [{ id: 'group', label: 'Occupancy group', kind: 'choice', choices: GROUPS.map(id => ({ id, label: `Group ${id}` })), answer: band.group }],
    steps: band.steps.map((s, i) => ({ text: fill(s), refs: i === band.steps.length - 1 ? band.codeRefs : [] }))
  }
}

function load(d: LabData, v: Values, step: MakeStep): Problem {
  const use = d.uses.find(u => u.id === v.use)!, area = num(v, 'area'), out = Math.min(num(v, 'out'), area), net = use.basis === 'net', counted = net ? area - out : area
  const raw = tidy(counted / use.factor), people = Math.ceil(raw)
  return {
    situation: 'Find how many people the code counts for this space. Choose the use, or change the areas.',
    givens: [{ id: 'use', label: 'What the space is for', kind: 'choice', choices: d.uses },
      { id: 'area', label: 'Whole floor area', kind: 'number', unit: 'sq ft', min: 50, max: 100000 },
      { id: 'out', label: 'Closets and toilet rooms within it', kind: 'number', unit: 'sq ft', min: 0, max: Math.max(0, Math.min(50000, area - 1)) }],
    asks: [{ id: 'people', label: 'Occupant load', kind: 'number', unit: 'people', hint: 'A whole number', answer: people, tolerance: 0 }],
    steps: [
      step(`Find the factor by what people do there, not by the occupancy group. For this use it is ${use.factor} square feet for each person, ${use.basis}.`, 'factors'),
      step(net && !out ? `Net means only the floor that people really use. No closets or toilet rooms need to come off, so use all ${n(area)} square feet.` : net ? `Net means only the floor that people really use. Leave out the closets and toilet rooms: ${n(area)} − ${n(out)} = ${n(counted)} square feet.`
        : `Gross means the whole floor area. The closets and toilet rooms stay in, so use all ${n(area)} square feet.`, 'area'),
      step(`Divide the area by the factor: ${n(counted)} ÷ ${use.factor} = ${n(raw)}.`, 'divide'),
      step(raw === people ? `The result is a whole number: ${n(people)} ${people === 1 ? 'person' : 'people'}.` : `Round up, because the load may not be less than the result: ${n(people)} ${people === 1 ? 'person' : 'people'}.`, 'divide')]
  }
}

function egress(d: LabData, v: Values, step: MakeStep): Problem {
  const e = d.egress, story = v.place === 'story', part = story ? 'stair' : 'door', people = num(v, 'people'), group = String(v.group), reduced = v.safety === 'both'
  const limit = e.oneExitMax[group]!, one = !story && people <= limit
  const exits = one ? 1 : people <= e.twoExitsMax ? 2 : people <= e.threeExitsMax ? 3 : 4
  const factor = e.perPerson[part][reduced ? 'reduced' : 'usual'], total = tidy(people * factor), share = tidy(total / exits), least = e.least[part], width = Math.max(share, least)
  const each = exits === 1 ? 'the' : 'each', gathering = !story && group === 'A' && people > e.mainExitAbove
  return {
    situation: story ? 'People leave an upper story by enclosed stairs, all of the same width. The building is not Group H or I-2. Leave out the extra width for accessible stairs. How many stairs, and how wide?' : `People leave one room by its doors, all of the same width.${gathering ? ' No door is the main exit.' : ''} How many doors, and how wide?`,
    givens: [{ id: 'place', label: 'Where', kind: 'choice', choices: [{ id: 'room', label: 'A room, by its doors' }, { id: 'story', label: 'An upper story, by stairs' }] },
      ...(story ? [] : [{ id: 'group', label: 'Occupancy group', kind: 'choice' as const, choices: Object.keys(e.oneExitMax).map(id => ({ id, label: `Group ${id}` })) }]),
      { id: 'people', label: 'Occupant load', kind: 'number', unit: 'people', min: story ? 100 : 1, max: 2000 },
      { id: 'safety', label: 'Fire protection', kind: 'choice', choices: [{ id: 'none', label: 'No sprinklers' }, { id: 'sprinklers', label: 'Sprinklers only' }, { id: 'both', label: 'Sprinklers and voice alarm' }] }],
    asks: [{ id: 'exits', label: story ? 'Stairs needed' : 'Doors needed', kind: 'number', unit: story ? 'stairs' : 'doors', hint: 'The fewest that the code allows', answer: exits, tolerance: 0 },
      { id: 'total', label: 'Total capacity needed', kind: 'number', unit: 'in.', hint: 'People times inches for each person', answer: total, tolerance: 0.05 },
      { id: 'width', label: story ? 'Least width of each stair' : 'Least clear width of each door', kind: 'number', unit: 'in.', hint: 'Compare the share with the least width. Give one decimal place', answer: width, tolerance: 0.1 }],
    steps: [
      story ? step(`Count the stairs from the people on the story. ${n(people)} people need ${exits}.`, 'storyExits')
        : one ? step(`A Group ${group} room may have one way out for up to ${limit} people. With ${n(people)}, one door is enough.`, 'oneExit')
          : step(`A Group ${group} room may have one way out for up to ${limit} people. With ${n(people)}, it needs ${exits}.`, 'oneExit', ...(exits > 2 ? ['threeExits'] : [])),
      step(`Choose the inches for each person: ${factor} for ${story ? 'stairs' : 'doors'} ${reduced ? 'with sprinklers and an emergency voice/alarm system' : v.safety === 'sprinklers' ? 'here. Sprinklers alone do not lower it: the building needs the voice alarm too' : 'in a building without sprinklers'}. Then ${n(people)} × ${factor} = ${n(total)} inches in all.`, story ? 'stairCapacity' : 'otherCapacity'),
      step(exits === 1 ? `One door carries all of it: ${n(share)} inches.` : `Share it equally: ${n(total)} ÷ ${exits} = ${n(share)} inches each. If one is lost, the ${exits === 2 ? 'other still gives' : 'others still give'} at least half of the total, as the code asks.`, ...(exits === 1 ? [] : ['loseOne'])),
      step(`${each === 'the' ? 'The' : 'Each'} ${part} also has a least width of ${least} inches${story ? ' at this occupant load' : ' clear'}. ${share > least ? `The share is larger, so it decides: ${n(width)} inches.${story ? '' : ' That can be a pair of doors, if one leaf alone gives 32 inches clear.'}` : `The share is ${share === least ? 'the same' : 'smaller'}, so the answer is ${n(width)} inches.`}`, story ? 'stairWidth' : 'doorWidth')],
    note: story ? 'This checks sections 1005 and 1011 only. In a building without sprinklers, a stair that is part of an accessible way out usually needs 48 inches clear between handrails (1009.3.2).' : `This takes the common path of egress travel as short enough. A long one can call for a second way out by itself.${gathering ? ` If a gathering room for more than ${e.mainExitAbove} people has a main exit, that exit must take at least half of them (1030.2).` : ''}`
  }
}

function clearance(d: LabData, v: Values, step: MakeStep): Problem {
  const c = d.clearance, m = num(v, 'measured')
  const kinds: Choice[] = [{ id: 'turning', label: 'Wheelchair turning circle' }, { id: 'floor', label: 'Clear floor space, length' }, { id: 'corridor', label: 'Corridor width' }, { id: 'apart', label: 'Distance between two exits' }, { id: 'ceiling', label: 'Ceiling height' }]
  const measured = (label: string, unit = 'in.', max = 400): Given => ({ id: 'measured', label, kind: 'number', unit, min: 1, max })
  const age: Given = { id: 'age', label: 'Building', kind: 'choice', choices: AGE }
  let givens: Given[], need: number, unit = 'in.', steps: Step[], note: string | undefined, hint = 'In inches'
  if (v.kind === 'turning' || v.kind === 'floor') {
    const turning = v.kind === 'turning', set = turning ? c.turning : c.floor, isNew = v.age === 'new'
    need = isNew ? set.new : set.old
    givens = [age, measured(turning ? 'Circle on the plan' : 'Length on the plan')]
    steps = [step(`The exam uses ICC A117.1-2017, which sets one size for new buildings and another for existing ones. This building is ${isNew ? 'new' : 'existing'}.`),
      step(turning ? `${isNew ? 'A new' : 'An existing'} building needs a circle at least ${need} inches across.` : `${isNew ? 'A new' : 'An existing'} building needs a space 30 inches wide and at least ${need} inches long.`, turning ? (isNew ? 'circleNew' : 'circleOld') : (isNew ? 'floorNew' : 'floorOld'))]
    note = turning ? 'The 2010 ADA Standards use 60 inches for all buildings (304.3). A T-shaped space is another way to comply.' : 'The 2010 ADA Standards use 48 inches for all buildings (305.3).'
  } else if (v.kind === 'corridor') {
    const people = num(v, 'people'), school = v.use === 'E', table = school && people >= c.corridor.schoolFrom ? c.corridor.school : people < c.corridor.fewBelow ? c.corridor.few : c.corridor.usual, capacity = tidy(people * d.egress.perPerson.door.usual)
    need = Math.max(table, capacity)
    givens = [{ id: 'use', label: 'Use', kind: 'choice', choices: [{ id: 'B', label: 'Offices' }, { id: 'E', label: 'School' }, { id: 'M', label: 'Shops' }] }, { id: 'people', label: 'People the corridor serves (no voice alarm)', kind: 'number', min: 1, max: 600 }, measured('Width on the plan')]
    steps = [step(school && people >= c.corridor.schoolFrom ? `A school corridor that serves ${c.corridor.schoolFrom} people or more is at least ${table} inches wide. This one serves ${n(people)}.`
      : `The table gives ${table} inches for a corridor that serves ${people < c.corridor.fewBelow ? `fewer than ${c.corridor.fewBelow}` : school ? `${c.corridor.fewBelow} to ${c.corridor.schoolFrom - 1} people` : `${c.corridor.fewBelow} people or more`} in this use. This one serves ${n(people)}.`, 'corridorWidth'),
    step(`Check the capacity too, without the reduced factor: ${n(people)} × ${d.egress.perPerson.door.usual} = ${n(capacity)} inches. The larger number decides: ${n(need)} inches.`, 'otherCapacity')]
    note = 'Health care corridors, homes and passages to equipment have other widths.'
  } else if (v.kind === 'apart') {
    const l = num(v, 'length'), w = num(v, 'width'), spr = v.sprinklers === 'yes', by = spr ? c.apart.sprinklers : c.apart.usual, diagonal = Math.sqrt(l * l + w * w)
    need = diagonal / by; unit = 'ft'; hint = 'In feet, to one decimal place'
    givens = [{ id: 'length', label: 'Room length', kind: 'number', unit: 'ft', min: 5, max: 400 }, { id: 'width', label: 'Room width', kind: 'number', unit: 'ft', min: 5, max: 400 }, { id: 'sprinklers', label: 'Sprinklers throughout the building', kind: 'choice', choices: YES_NO }, measured('Exits apart on the plan', 'ft', 600)]
    steps = [step(`Find the longest diagonal of the room: √(${n(l)}² + ${n(w)}²) = ${n(diagonal)} feet.`),
      step(`${spr ? 'With sprinklers throughout, take one-third' : 'Without sprinklers throughout, take one-half'}: ${n(diagonal)} ÷ ${by} = ${n(need)} feet, in a straight line.`, 'apart')]
    note = 'This is for a rectangular room that needs two ways out. Exit stairs joined by a rated corridor are measured along the corridor.'
  } else {
    const service = v.room === 'service'
    need = service ? c.ceiling.service : c.ceiling.usual
    givens = [{ id: 'room', label: 'Room', kind: 'choice', choices: [{ id: 'usual', label: 'Office, shop or corridor' }, { id: 'service', label: 'Toilet room, kitchen or storage' }] }, measured('Ceiling height on the section')]
    steps = [step(service ? `Toilet rooms, bathrooms, kitchens, storage rooms and laundry rooms may be lower: 7 feet, or ${need} inches.` : `Rooms that people occupy, and corridors, need 7 feet 6 inches, or ${need} inches.`, 'ceiling')]
    note = 'Sloped ceilings, beams in houses, and mezzanines have their own rules.'
  }
  const ok = m >= need - 1e-9
  return {
    situation: 'Find the least size that the code allows, then decide if the design passes.',
    givens: [{ id: 'kind', label: 'What to check', kind: 'choice', choices: kinds }, ...givens],
    asks: [{ id: 'need', label: 'Least size allowed', kind: 'number', unit, hint, answer: need, tolerance: 0.1 }, { id: 'ok', label: 'Does the design pass?', kind: 'choice', choices: YES_NO, answer: ok ? 'yes' : 'no' }],
    steps: [...steps, step(`The design shows ${n(m)} ${unit === 'ft' ? 'feet' : 'inches'}, and ${!ok && n(m) === n(need) ? 'a little over ' : ''}${n(need)} is the least. It ${ok ? 'passes' : 'does not pass'}.`)], note
  }
}

/** Class of a product from the tunnel test, or null when it is outside every class. */
export const classOf = (d: LabData, flame: number, smoke: number) => smoke > d.finish.smokeMax ? null : (['A', 'B', 'C'] as const).find(c => flame <= d.finish.flameMax[c]) ?? null

function finish(d: LabData, v: Values, step: MakeStep): Problem {
  const g = d.finish.groups.find(x => x.id === v.group)!, spr = v.sprinklers === 'yes', at = num(v, 'place'), need = (spr ? g.sprinklers : g.none)[at]!, flame = num(v, 'flame'), smoke = num(v, 'smoke')
  const got = classOf(d, flame, smoke), ok = !!got && got <= need, where = ['an exit stair', 'a corridor', 'a room'][at]!
  return {
    situation: 'The walls of this building get a new panel as their finish. It is six stories high. Which class does the place need, and does the panel qualify?',
    givens: [{ id: 'group', label: 'Building', kind: 'choice', choices: d.finish.groups }, { id: 'place', label: 'Place', kind: 'choice', choices: PLACES }, { id: 'sprinklers', label: 'Sprinklers throughout the building', kind: 'choice', choices: YES_NO },
      { id: 'flame', label: 'Flame spread index of the panel', kind: 'number', min: 0, max: 500 }, { id: 'smoke', label: 'Smoke-developed index of the panel', kind: 'number', min: 0, max: 900 }],
    asks: [{ id: 'need', label: 'Lowest class allowed there', kind: 'choice', choices: CLASSES, answer: need }, { id: 'got', label: 'Class of the panel', kind: 'choice', choices: [...CLASSES, { id: 'none', label: 'No class' }], answer: got ?? 'none' },
      { id: 'ok', label: 'May the panel be used there?', kind: 'choice', choices: YES_NO, answer: ok ? 'yes' : 'no' }],
    steps: [
      step(`Read the table by group, place and sprinklers. For ${g.label}, ${where} ${spr ? 'with' : 'without'} sprinklers needs Class ${need} or better.`, 'finishTable'),
      step(smoke > d.finish.smokeMax ? `Check the smoke first. An index of ${n(smoke)} is over ${d.finish.smokeMax}, so the panel has no class, whatever its flame spread.`
        : got ? `The smoke-developed index is ${n(smoke)}, within ${d.finish.smokeMax}. A flame spread index of ${n(flame)} is Class ${got}.` : `The smoke-developed index is within ${d.finish.smokeMax}, but a flame spread index of ${n(flame)} is over ${d.finish.flameMax.C}, so the panel has no class.`, 'classes'),
      step(!got ? 'A material without a class cannot be used here on this test.' : ok ? `Class ${got} is ${got === need ? 'just what is needed' : 'better than needed'}, so the panel may be used. A is the strictest class and C the least strict.` : `Class ${got} is not as good as Class ${need}, so choose another panel. A is the strictest class and C the least strict.`)],
    note: [g.note, spr ? '' : 'Most new six-story buildings must have sprinklers (903.2). The values without them matter mainly for existing buildings.'].filter(Boolean).join(' ') || undefined
  }
}

export function isRight(a: Ask, given: string): boolean {
  if (a.kind === 'choice') return given === a.answer
  const x = Number(given.replaceAll(',', ''))
  return given.trim() !== '' && Math.abs(x - a.answer) <= a.tolerance + 1e-9
}

/** New numbers for a skill. Limits come up often, because that is where a mistake is made. */
export function randomValues(lab: Lab, skill: LabSkillId, before?: Values, random = Math.random): Values {
  const pick = <T>(l: readonly T[]) => l[Math.floor(random() * l.length)]!, between = (a: number, b: number, by = 1) => Math.floor(a / by + random() * (Math.floor(b / by) - Math.floor(a / by) + 1)) * by
  const d = lab.data, yes = () => pick(['yes', 'no']), e = d.egress, c = d.clearance
  if (skill === 'occupancy') {
    const open = usable(lab.cases), next = pick(open.length > 1 ? open.filter(x => x.id !== before?.case) : open), at = Math.floor(random() * next.bands.length)
    const from = at ? next.bands[at - 1]!.upTo! + 1 : next.number.min, to = next.bands[at]!.upTo ?? next.number.max
    return { case: next.id, n: random() < 0.3 && next.bands[at]!.upTo ? to : between(from, to) }
  }
  if (skill === 'load') {
    const net = random() < 0.5, u = pick(d.uses.filter(x => x.id !== before?.use && (x.basis === 'net') === net)), area = between(u.min, u.max, 10)
    return { use: u.id, area, out: between(Math.ceil(area * 0.04), Math.ceil(area * 0.14), 10) }
  }
  if (skill === 'egress') {
    const place = pick(['room', 'room', 'story']), group = pick(Object.keys(e.oneExitMax)), limit = e.oneExitMax[group]!
    const people = place === 'story' ? pick([between(100, 500, 5), between(501, 1000), between(1001, 1500, 10)]) : pick([between(10, limit), pick([limit, limit + 1]), between(limit + 2, 500), between(501, 1000)])
    return { place, group, people, safety: pick(['none', 'sprinklers', 'both']) }
  }
  if (skill === 'clearance') {
    const kind = pick(['turning', 'floor', 'corridor', 'apart', 'ceiling'].filter(k => k !== before?.kind)), off = pick([-6, -3, -1, 0, 1, 4])
    if (kind === 'turning' || kind === 'floor') { const age = pick(['new', 'old']) as 'new' | 'old', set = kind === 'turning' ? c.turning : c.floor; return { kind, age, measured: random() < 0.4 ? set.old + pick([0, 3]) : set[age] + off } }
    const base: Values = kind === 'corridor' ? { kind, use: pick(['B', 'E', 'M']), people: pick([between(12, 49), between(50, 99), between(100, 320)]), measured: 1 }
      : kind === 'apart' ? { kind, length: between(24, 120, 2), width: between(20, 80, 2), sprinklers: yes(), measured: 1 } : { kind, room: pick(['usual', 'service']), measured: 1 }
    const need = problem(lab, skill, base).asks[0]!.answer as number
    return { ...base, measured: kind === 'corridor' && random() < 0.3 ? c.corridor.usual : Math.max(1, off < 0 ? Math.floor(need) + off : Math.ceil(need) + off) }
  }
  const flame = pick([between(0, 25, 5), 25, between(30, 75, 5), 75, between(80, 200, 5), between(80, 200, 5), 210])
  return { group: pick(d.finish.groups.filter(g => g.id !== before?.group)).id, place: pick(PLACES).id, sprinklers: yes(), flame, smoke: random() < 0.15 ? 500 : between(20, 450, 10) }
}

/** Values the learner may have made impossible by changing another one, put back in range. */
export function tidyValues(lab: Lab, skill: LabSkillId, v: Values, before: Values): Values {
  // A new choice of check or place needs numbers of its own.
  if (skill === 'clearance' && v.kind !== before.kind) { for (let i = 0; i < 400; i++) { const r = randomValues(lab, skill); if (r.kind === v.kind) return r } }
  if (skill === 'egress' && v.place === 'story') return { ...v, people: Math.max(100, num(v, 'people')) }
  if (skill === 'load' && num(v, 'out') >= num(v, 'area')) return { ...v, out: 0 }
  return v
}
