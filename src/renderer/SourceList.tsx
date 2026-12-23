import { sourceRows } from '../core/sources'
import type { Source } from '../core/types'

/** Where a question or card comes from: one row for each work. Its name leads, and the rest recedes. */
export const SourceList = ({ sources }: { sources: Source[] }) => <ul className="sources">{sourceRows(sources).map((s, i) => <li key={i}>
  {s.name}{s.detail && ' '}<span className="soft">{s.detail}{s.where && `, ${s.where}`}</span>
  {s.url && <> <button className="link" onClick={() => void window.idfx.openSource(s.url!)}>Open in browser</button></>}</li>)}</ul>
