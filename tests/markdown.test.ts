import { describe, expect, it } from 'vitest'
import { inSentence, parseInline, parseMarkdown } from '../src/core/markdown'

const strong = (...children: unknown[]) => ({ style: 'strong', children }), em = (...children: unknown[]) => ({ style: 'em', children })

describe('inline marks', () => {
  it('reads bold, italic and both together', () => {
    expect(parseInline('a **b** and *c*.')).toEqual(['a ', strong('b'), ' and ', em('c'), '.'])
    expect(parseInline('**b *c* d**')).toEqual([strong('b ', em('c'), ' d')])
    expect(parseInline('*b **c** d*')).toEqual([em('b ', strong('c'), ' d')])
    expect(parseInline('***x***')).toEqual([strong(em('x'))])
  })
  it.each(['2 * 3 * 4', '2*3*4', '**open', 'a * b', '*', '****', 'one* two*', '<b>x</b> <script>'])('leaves %s as text', t => expect(parseInline(t).join('')).toBe(t))
})

describe('blocks', () => {
  it('joins wrapped lines and splits on blank lines', () => {
    expect(parseMarkdown('one\ntwo\r\n\r\n\nthree')).toEqual([{ type: 'p', children: ['one two'] }, { type: 'p', children: ['three'] }])
  })
  it('reads lists with or without a blank line before them', () => {
    expect(parseMarkdown('Order:\n1. **a**\n2. b\n   more\n\n3. c\n\nEnd')).toEqual([
      { type: 'p', children: ['Order:'] }, { type: 'ol', start: 1, items: [[strong('a')], ['b more'], ['c']] }, { type: 'p', children: ['End'] }])
    expect(parseMarkdown('- a\n* b')).toEqual([{ type: 'ul', start: 1, items: [['a'], ['b']] }])
  })
  it('keeps the number of a list that carries on after bullets', () => {
    expect(parseMarkdown('1. a\n- x\n2. b').map(b => b.type === 'p' ? 0 : b.start)).toEqual([1, 1, 2])
  })
  it('does not turn a wrapped number or a bold line into a list', () => {
    expect(parseMarkdown('adopted in\n21. That year')).toEqual([{ type: 'p', children: ['adopted in 21. That year'] }])
    expect(parseMarkdown('**Bold** start')).toEqual([{ type: 'p', children: [strong('Bold'), ' start'] }])
  })
  it('returns nothing for empty text', () => expect(parseMarkdown(' \n')).toEqual([]))
})
it('reads glossary links, alone and inside other text', () => {
  expect(parseInline('the [[net-area]] or **big** [[gross-area|Gross]].')).toEqual(['the ', { term: 'net-area' }, ' or ', { style: 'strong', children: ['big'] }, ' ', { term: 'gross-area', text: 'Gross' }, '.'])
  expect(parseInline('A **[[net-area|Net]] rule**, *[[scale]]*')).toEqual(['A ', strong({ term: 'net-area', text: 'Net' }, ' rule'), ', ', em({ term: 'scale' })])
  expect(parseInline('[[Not a term]]')).toEqual(['[[Not a term]]'])
})
it('writes a term as it reads inside a sentence', () => {
  expect(['Occupant load', 'PCBs', 'Americans with Disabilities Act (ADA)', 'Construction type (IBC)'].map(inSentence)).toEqual(['occupant load', 'PCBs', 'Americans with Disabilities Act', 'construction type'])
})
