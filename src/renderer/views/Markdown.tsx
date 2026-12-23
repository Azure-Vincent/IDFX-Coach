import { Fragment } from 'react'
import { type Inline, parseInline, parseMarkdown } from '../../core/markdown'
import { Term } from './Term'

const inline = (list: Inline[]): React.ReactNode => list.map((x, i) => {
  if (typeof x === 'string') return <Fragment key={i}>{x}</Fragment>
  if ('term' in x) return <Term key={i} id={x.term} text={x.text} />
  const Tag = x.style
  return <Tag key={i}>{inline(x.children)}</Tag>
})

/** Lesson text as React elements. Anything that looks like HTML is shown as plain text. */
export function Markdown({ text }: { text: string }) {
  return <>{parseMarkdown(text).map((b, i) => {
    if (b.type === 'p') return <p key={i}>{inline(b.children)}</p>
    const items = b.items.map((x, j) => <li key={j}>{inline(x)}</li>)
    return b.type === 'ul' ? <ul key={i}>{items}</ul> : <ol key={i} start={b.start}>{items}</ol>
  })}</>
}

/** One line of lesson text, without a paragraph around it */
export const InlineText = ({ text }: { text: string }) => <>{inline(parseInline(text))}</>
