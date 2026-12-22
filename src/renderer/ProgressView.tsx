import type { Bootstrap } from '../core/types'

const SURE = { guess: 'Guess', fairly: 'Fairly sure', certain: 'Certain' }
export function ProgressView({ data: { progress: p, exam, questions } }: { data: Bootstrap }) {
  return <div className="page"><h1>Progress</h1>
    <p>{p.total ? `${p.correct} of ${p.total} verified practice questions correct.` : 'No verified practice answers yet.'} {p.sampleTotal > 0 && `${p.sampleTotal} sample answers are saved but not counted.`}</p>
    <div className="scroll" role="region" aria-label="By content area" tabIndex={0}><table><caption>By content area</caption><thead><tr><th scope="col">Area</th><th scope="col">Exam weight</th><th scope="col">Answered</th><th scope="col">Correct</th></tr></thead>
      <tbody>{exam.areas.map(a => { const x = p.areas.find(y => y.area === a.id); return <tr key={a.id}><th scope="row">{a.name}</th><td>{a.weight}%</td><td>{x?.answered ?? 0}</td><td>{(x?.answered ?? 0) < 10 ? 'Not enough data' : `${Math.round(x!.correct / x!.answered * 100)}%`}</td></tr> })}</tbody></table></div>
    {p.recent.length > 0 && <div className="scroll" role="region" aria-label="Recent answers" tabIndex={0}><table><caption>Recent answers</caption><thead><tr><th scope="col">Question</th><th scope="col">Result</th><th scope="col">Confidence</th><th scope="col">Set</th><th scope="col">When</th></tr></thead>
      <tbody>{p.recent.map(r => <tr key={r.at}><th scope="row">{questions.find(q => q.id === r.questionId)?.stem.slice(0, 70) ?? r.questionId}…</th><td className={r.correct ? 'good' : 'bad'}>{r.correct ? 'Correct' : 'Not correct'}</td><td>{SURE[r.confidence]}</td><td>{r.mode === 'samples' ? 'Sample' : 'Verified'}</td><td>{new Date(r.at).toLocaleString()}</td></tr>)}</tbody></table></div>}
  </div>
}
