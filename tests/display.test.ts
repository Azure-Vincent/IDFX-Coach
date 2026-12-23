import { expect, it } from 'vitest'
import { sizeForKey } from '../src/core/display'
import { editionLabel, pageLabel, sourceRows } from '../src/core/sources'
import type { Source } from '../src/core/types'

it('steps through the text sizes and stops at each end', () => {
  expect(sizeForKey('=', 1)).toBe(1.1); expect(sizeForKey('+', 1.4)).toBe(1.6); expect(sizeForKey('+', 1.6)).toBe(1.6)
  expect(sizeForKey('-', 1)).toBe(0.9); expect(sizeForKey('-', 0.9)).toBe(0.9); expect(sizeForKey('_', 1.6)).toBe(1.4); expect(sizeForKey('0', 1.6)).toBe(1)
  // A size that is not on the list, from an older file, moves to its neighbour
  expect(sizeForKey('+', 1.25)).toBe(1.3); expect(sizeForKey('-', 1.25)).toBe(1.2)
  expect(sizeForKey('a', 1)).toBeNull(); expect(sizeForKey('Enter', 1)).toBeNull()
})
it('names editions in one way', () => {
  expect(['8th', '8th ed.', '7th edition', '2021', 'September 1997', undefined].map(editionLabel)).toEqual(['8th ed.', '8th ed.', '7th ed.', '2021', 'September 1997', ''])
})
it('joins entries of one work and keeps every word', () => {
  const cg = (page: string, edition = '8th'): Source => ({ id: 'CG', title: 'The Codes Guidebook for Interiors', edition, page })
  const ibc = (page: string): Source => ({ id: 'IBC', title: 'International Building Code', edition: '2021', page })
  expect(sourceRows([cg('xxiii'), cg('99-113', '8th ed.'), cg('99-113'), ibc('section 303.1.1, printed page 3-1'), ibc('Table 1004.5, printed page 10-3')])).toEqual([
    { name: 'The Codes Guidebook for Interiors', detail: '', where: '8th ed., pp. xxiii, 99-113' },
    { name: 'International Building Code', detail: '', where: '2021, section 303.1.1, printed page 3-1; Table 1004.5, printed page 10-3' }])
  expect(sourceRows([{ id: 'WEB', title: 'A guide (US EPA, 2004), older', page: 'p. 34', url: 'https://a' }, { id: 'WEB', title: 'A guide (US EPA, 2004), older', url: 'https://b' }])).toEqual([
    { name: 'A guide', detail: '(US EPA, 2004), older', where: 'p. 34', url: 'https://a' }, { name: 'A guide', detail: '(US EPA, 2004), older', where: '', url: 'https://b' }])
  expect(pageLabel('39 and 42')).toBe('pp. 39 and 42'); expect(pageLabel('ch. 5, Site Context')).toBe('ch. 5, Site Context')
})
