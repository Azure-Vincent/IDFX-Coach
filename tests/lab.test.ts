import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { classOf, isRight, openSkills, problem, randomValues, tidyValues, type Lab, type Values } from '../src/core/lab'
import type { LabSkillId, OccupancyCase } from '../src/core/types'

const read = (f: string) => JSON.parse(readFileSync(`content/${f}`, 'utf8'))
const cases = (read('occupancy-cases.json') as OccupancyCase[]).map(c => ({ ...c, status: 'verified' as const }))
const lab: Lab = { data: read('code-lab.json'), cases }
const answers = (skill: LabSkillId, v: Values) => Object.fromEntries(problem(lab, skill, v).asks.map(a => [a.id, a.answer]))

describe('Code Lab', () => {
  it('stays closed until every value is confirmed', () => {
    expect(openSkills(lab)).toEqual(['occupancy', 'load', 'egress', 'clearance', 'finish'])
    const data = structuredClone(lab.data); delete data.refs.circleNew!.confirmedOn
    expect(openSkills({ data, cases })).not.toContain('clearance')
    expect(openSkills({ data, cases: cases.map(c => ({ ...c, status: 'needs_review' })) })).not.toContain('occupancy')
  })
  it('finds occupant loads with net, gross and rounding up', () => {
    expect(answers('load', { use: 'classroom', area: 900, out: 0 }).people).toBe(45)
    expect(answers('load', { use: 'classroom', area: 900, out: 90 }).people).toBe(41)
    expect(answers('load', { use: 'office', area: 3000, out: 300 }).people).toBe(20)
    expect(answers('load', { use: 'office', area: 3010, out: 0 }).people).toBe(21)
  })
  it('counts exits at each limit', () => {
    const room = (people: number, group = 'B') => answers('egress', { place: 'room', group, people, safety: 'none' }).exits
    expect([49, 50, 500, 501, 1000, 1001].map(x => room(x))).toEqual([1, 2, 2, 3, 3, 4])
    expect([29, 30].map(x => room(x, 'S'))).toEqual([1, 2])
    expect(answers('egress', { place: 'story', people: 500, safety: 'none' }).exits).toBe(2)
  })
  it('sizes doors and stairs, and lowers the factor only with sprinklers and a voice alarm', () => {
    expect(answers('egress', { place: 'story', people: 400, safety: 'none' })).toEqual({ exits: 2, total: 120, width: 60 })
    expect(answers('egress', { place: 'story', people: 400, safety: 'sprinklers' }).total).toBe(120)
    expect(answers('egress', { place: 'story', people: 400, safety: 'both' })).toEqual({ exits: 2, total: 80, width: 44 })
    expect(answers('egress', { place: 'room', group: 'A', people: 400, safety: 'none' })).toEqual({ exits: 2, total: 80, width: 40 })
    expect(answers('egress', { place: 'room', group: 'A', people: 60, safety: 'both' })).toEqual({ exits: 2, total: 9, width: 32 })
  })
  it('checks clearances by edition and use', () => {
    expect(answers('clearance', { kind: 'turning', age: 'new', measured: 60 })).toEqual({ need: 67, ok: 'no' })
    expect(answers('clearance', { kind: 'turning', age: 'old', measured: 60 })).toEqual({ need: 60, ok: 'yes' })
    expect(answers('clearance', { kind: 'corridor', use: 'E', people: 100, measured: 44 })).toEqual({ need: 72, ok: 'no' })
    expect(answers('clearance', { kind: 'corridor', use: 'B', people: 49, measured: 36 })).toEqual({ need: 36, ok: 'yes' })
    expect(answers('clearance', { kind: 'corridor', use: 'M', people: 300, measured: 60 })).toEqual({ need: 60, ok: 'yes' })
    expect(answers('clearance', { kind: 'apart', length: 40, width: 30, sprinklers: 'no', measured: 25 })).toEqual({ need: 25, ok: 'yes' })
    expect(answers('clearance', { kind: 'apart', length: 40, width: 30, sprinklers: 'yes', measured: 16 }).ok).toBe('no')
  })
  it('classes a finish by flame and smoke, and compares it with the table', () => {
    expect([25, 26, 75, 76, 200, 201].map(f => classOf(lab.data, f, 450))).toEqual(['A', 'B', 'B', 'C', 'C', null])
    expect(classOf(lab.data, 10, 451)).toBeNull()
    expect(answers('finish', { group: 'B', place: '0', sprinklers: 'no', flame: 30, smoke: 100 })).toEqual({ need: 'A', got: 'B', ok: 'no' })
    expect(answers('finish', { group: 'B', place: '1', sprinklers: 'yes', flame: 100, smoke: 100 })).toEqual({ need: 'C', got: 'C', ok: 'yes' })
  })
  it('makes problems that are in range, solvable, and varied, for every skill', () => {
    for (const skill of openSkills(lab)) {
      let v: Values | undefined; const verdicts = new Set<string>()
      for (let i = 0; i < 1500; i++) {
        v = randomValues(lab, skill, v)
        const p = problem(lab, skill, v)
        for (const g of p.givens) if (g.kind === 'number') { const x = Number(v[g.id]); expect(Number.isInteger(x) && x >= g.min && x <= g.max, `${skill} ${JSON.stringify(v)} ${g.id}`).toBe(true) } else expect(g.choices.some(c => c.id === String(v![g.id])), `${skill} ${g.id}`).toBe(true)
        for (const a of p.asks) { expect(isRight(a, String(a.answer)), `${skill} ${a.id}`).toBe(true); if (a.kind === 'choice') expect(a.choices.some(c => c.id === a.answer)).toBe(true); if (a.id === 'ok') verdicts.add(String(a.answer)) }
        expect(p.steps.map(s => s.text).join(' ')).not.toMatch(/NaN|undefined|Infinity|\{n\}/)
        expect(new Set(p.steps.map(s => s.text)).size).toBe(p.steps.length)
      }
      if (skill === 'clearance' || skill === 'finish') expect(verdicts.size).toBe(2)
    }
  })
  it('accepts a rounded answer and refuses an empty one', () => {
    const need = problem(lab, 'clearance', { kind: 'apart', length: 50, width: 30, sprinklers: 'yes', measured: 20 }).asks[0]!
    expect(isRight(need, '19.4')).toBe(true); expect(isRight(need, '19')).toBe(false); expect(isRight(need, '')).toBe(false)
  })
  it('gives a new check numbers of its own', () => {
    const before = { kind: 'turning', age: 'new', measured: 60 }
    expect(tidyValues(lab, 'clearance', { ...before, kind: 'apart' }, before)).toHaveProperty('length')
    expect(tidyValues(lab, 'egress', { place: 'story', group: 'B', people: 12, safety: 'none' }, {}).people).toBe(100)
  })
  it('says what a problem leaves out, where that would change the answer', () => {
    const p = (skill: LabSkillId, v: Values) => problem(lab, skill, v)
    expect(p('egress', { place: 'room', group: 'A', people: 301, safety: 'none' }).situation).toContain('No door is the main exit')
    expect(p('egress', { place: 'room', group: 'A', people: 300, safety: 'none' }).situation).not.toContain('main exit')
    expect(p('egress', { place: 'story', people: 300, safety: 'none' }).situation).toContain('accessible stairs')
    expect(p('clearance', { kind: 'corridor', use: 'E', people: 70, measured: 44 }).steps[0]!.text).toContain('50 to 99 people')
    expect(p('clearance', { kind: 'apart', length: 41, width: 32, sprinklers: 'no', measured: 26 }).steps.at(-1)!.text).toContain('a little over 26')
    expect(tidyValues(lab, 'load', { use: 'office', area: 50, out: 200 }, {}).out).toBe(0)
  })
})
