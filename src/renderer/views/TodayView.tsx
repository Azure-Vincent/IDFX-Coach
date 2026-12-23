import { useEffect, useMemo, useRef } from 'react'
import { dueLessons } from '../../core/lessons'
import { areaMastery, pace, readiness, reasons, studyNext, taskPriorities, unreadLessons, type AreaMastery } from '../../core/mastery'
import { daysBetween, localDay } from '../../core/dates'
import { FINAL_DAYS, MAX_WEEKS, buildPlan, isDate, type PlanItem, type PlanWeek } from '../../core/plan'
import { DIAGNOSTIC, pickDiagnostic } from '../../core/diagnostic'
import { eligible, sessionOf, unfinished } from '../../core/session'
import { pageLabel, type ViewProps } from '../view'
import { ScheduleForm } from './ScheduleForm'
import './today.css'

// Plan days are calendar days, so they are formatted in UTC to stay on the same day everywhere.
const show = (day: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(undefined, { ...o, timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`))
const short = (d: string) => show(d, { day: 'numeric', month: 'short' })
const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`
const time = (m: number) => { const h = Math.floor(m / 60), r = Math.round(m % 60); return [h && `${h} h`, (r || !h) && `${r} min`].filter(Boolean).join(' ') }
/** Items of this week shown before the rest are folded away */
const SHOWN = 6
const percent = (n: number) => `${Math.round(n * 100)}%`

function trend({ trend: t }: AreaMastery) {
  if (t === null) return <span className="soft">Not enough data</span>
  const n = Math.round(t * 100)
  return n ? `${n > 0 ? 'Up' : 'Down'} ${Math.abs(n)} ${Math.abs(n) === 1 ? 'point' : 'points'}` : 'No change'
}

/** dueCards and dueMistakes are optional: each link appears only when its count is passed. */
export function TodayView({ data, go, start, resume, onSettings, dueCards, dueMistakes }: ViewProps & { dueCards?: number; dueMistakes?: number }) {
  const today = localDay(new Date()), { settings } = data
  const v = useMemo(() => {
    const tasks = taskPriorities(data, today)
    const left = isDate(settings.testDate) ? daysBetween(today, settings.testDate) : Infinity
    return {
      next: studyNext(data, today, left >= 0 && left <= FINAL_DAYS), areas: areaMastery(data, today), ready: readiness(data), pace: pace(data),
      verified: eligible(data.questions).length,
      plan: buildPlan({ today, testDate: settings.testDate, weeklyHours: settings.weeklyHours, lessons: unreadLessons(data.lessons, data.history, tasks), tasks })
    }
  }, [data.exam, data.questions, data.lessons, data.history, settings.testDate, settings.weeklyHours, today])
  const { next, plan } = v
  const checks = useMemo(() => dueLessons(data.lessons, data.questions, data.history.attempts, today), [data.lessons, data.questions, data.history.attempts, today])
  const heading = useRef<HTMLHeadingElement>(null), planned = plan.status === 'ok', was = useRef(planned)
  // Setting or clearing the schedule swaps the form for the plan or back, so move focus to the section's heading.
  useEffect(() => { if (planned !== was.current) heading.current?.focus(); was.current = planned }, [planned])

  const kinds = { lesson: 'Lesson', practice: 'Practice', mock: 'Mock exam', review: 'Review' }
  const item = (x: PlanItem, i: number) => <li key={i}><span className="minutes">{time(x.minutes)}</span> <span className="soft">{kinds[x.kind]}</span> <span>{
    x.kind === 'lesson' ? <button className="link" onClick={() => go('lessons', x.lessonId)}>{x.title}</button>
      : x.kind === 'practice' ? x.name : x.kind === 'mock' ? <button className="link" onClick={() => go('mock')}>{data.exam.items.total} questions, {data.exam.minutes / 60} hours</button> : 'Mistakes, flashcards and weak spots'}</span></li>
  const list = (items: PlanItem[]) => <ul className="plan">{items.map(item)}</ul>
  const week = (w: PlanWeek) => w.items.length ? list(w.items) : <p>Nothing planned. There is too little time left in this week for another item.</p>
  // A long week shows its first items. One or two more are not worth a click.
  const now = plan.status === 'ok' ? plan.weeks[0]! : undefined, cut = now && now.items.length > SHOWN + 2 ? SHOWN : Infinity
  // Page lists can run over three lines, so they sit together in one place instead of between the lessons.
  const pages = plan.status === 'ok' ? plan.weeks.flatMap(w => { const l = w.items.flatMap(x => x.kind === 'lesson' && x.pages ? [{ ...x, pages: x.pages }] : []); return l.length ? [{ week: w, lessons: l }] : [] }) : []
  const range = (w: PlanWeek) => w.start === w.end ? short(w.start) : `${short(w.start)} to ${short(w.end)}`
  const form = <ScheduleForm settings={settings} onSettings={onSettings} />
  const { ready } = v
  const diagnostic = unfinished(data.sessions.diagnostic), taken = data.history.attempts.some(a => a.mode === 'diagnostic')
  const begin = () => start(sessionOf(pickDiagnostic(data.exam, data.questions, data.history), 'diagnostic'))
  const needs = [ready.missing.answers && `${ready.missing.answers} more first answers in total`, ...ready.missing.areas.map(a => `${a.needed} more in ${a.name}`)].filter(Boolean)
  // Once the learner has as many answers as the diagnostic would give, it is still there but no longer in the way.
  const later = !diagnostic && ready.firstAnswers >= DIAGNOSTIC
  const offer = (diagnostic || !taken) && <section className="diagnostic">
    <h2>Find your starting point</h2>
    {diagnostic ? <><p>{diagnostic.items.filter(i => i.correct !== undefined).length} of {diagnostic.items.length} diagnostic questions answered. Your place is saved.</p>
      <button onClick={() => resume('diagnostic')}>Resume diagnostic</button></>
      : <><p>The diagnostic has {DIAGNOSTIC} questions in the same proportions as the exam and takes about {Math.round(DIAGNOSTIC * v.pace.target / 300) * 5} minutes. Your results put the topics you need most at the front of your plan. You can stop and resume.</p>
        <button onClick={begin}>Start diagnostic</button></>}
  </section>

  return (
    <div className="page today">
      <h1>Today</h1>
      {'daysLeft' in plan && <p><b>{days(plan.daysLeft)}</b> until your test on {show(settings.testDate!, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}.</p>}
      {plan.status === 'today' && <p><b>Your test is today.</b> Your plan is finished.</p>}

      <section className="resume next">
        <h2>Study this next</h2>
        {next ? <>
          <p className="big">{next.kind === 'lesson' ? next.lesson.title : next.task.name}</p>
          <p>{next.kind === 'lesson' && next.lesson.title !== next.task.name && (next.lesson.task === next.task.task ? `Topic: ${next.task.name}. ` : `Read this first for the topic ${next.task.name}. `)}{reasons(next.task).join(' ')}</p>
          {next.kind === 'lesson' && next.lesson.status !== 'verified' && <p><b className="bad">Unverified lesson.</b> Check its facts against the sources before you rely on them.</p>}
        </> : <p>There are no unread lessons or verified questions left to suggest.</p>}
        <div className="actions">
          {!next ? <button className="primary" onClick={() => go('practice')}>Go to practice</button>
            : next.kind === 'lesson' ? <button className="primary" onClick={() => go('lessons', next.lesson.id)}>Open lesson, {next.lesson.minutes} min</button>
              : <button className="primary" onClick={() => go('weak', next.task.task)}>Practice this topic</button>}
          {dueCards !== undefined && <button className="link" onClick={() => go('cards')}>{dueCards} {dueCards === 1 ? 'flashcard' : 'flashcards'} to study</button>}
          {!!dueMistakes && <button className="link" onClick={() => go('mistakes')}>{dueMistakes} {dueMistakes === 1 ? 'mistake' : 'mistakes'} to re-test</button>}
          {checks.length > 0 && <button className="link" onClick={() => go('lessons', checks.length === 1 ? checks[0]!.id : undefined)}>{checks.length} later {checks.length === 1 ? 'check' : 'checks'} ready</button>}
        </div>
      </section>

      {!later && offer}

      <div className={planned ? 'sides' : 'sides open'}>
        <section>
          <h2 ref={heading} tabIndex={-1}>{planned ? 'This week' : 'Your plan'}</h2>
          {plan.status === 'ok' && now ? <>
            <p>{range(now)}, {time(now.minutes)} planned from {settings.weeklyHours} h a week.</p>
            {plan.short && <p>Your test is within two weeks, so the plan is only mock exams and review.</p>}
            {cut < now.items.length ? list(now.items.slice(0, cut)) : week(now)}
            {cut < now.items.length && <details><summary>{now.items.length - cut} more this week</summary>{list(now.items.slice(cut))}</details>}
            {plan.weeks.length > 1 && <details><summary>{plan.weeks.length - 1} following {plan.weeks.length === 2 ? 'week' : 'weeks'}</summary>
              {plan.weeks.slice(1).map(w => <section key={w.start}><h3>{range(w)}, {time(w.minutes)}</h3>{week(w)}</section>)}</details>}
            {pages.length > 0 && <details><summary>Guidebook pages for these lessons</summary>
              {pages.map(p => <section key={p.week.start}><h3>{p.week === now ? 'This week' : range(p.week)}</h3>
                <dl>{p.lessons.map(l => <div key={l.lessonId}><dt>{l.title}</dt><dd className="soft">{pageLabel(l.pages)}</dd></div>)}</dl></section>)}</details>}
            <details><summary>Change test date or hours</summary>{form}</details>
            <div className="about">
              {plan.unplaced > 0 && !plan.truncated && <p>{plan.short ? `You have ${plan.unplaced} unread ${plan.unplaced === 1 ? 'lesson' : 'lessons'}. Read the most useful in your review time.`
                : `${plan.unplaced} unread ${plan.unplaced === 1 ? 'lesson does' : 'lessons do'} not fit before the last two weeks. Add hours, or read the most useful in your review time.`}</p>}
              {!plan.mocks && !plan.truncated && <p>Your hours in the last two weeks are too few for a 3 hour mock exam.</p>}
              {plan.truncated && <p>Your test is more than {MAX_WEEKS} weeks away. The plan covers the first {MAX_WEEKS} weeks.</p>}
              <p className="soft">{!plan.short && 'Lessons come first, then practice, by priority. The last 14 days are for mock exams and review. '}The plan updates as you study. Guidebook reading is not included in the times.</p>
            </div>
          </> : <>
            <p>{plan.status !== 'ok' && { no_date: settings.weeklyHours ? 'Add your test date to get a weekly plan.' : 'Add your test date and weekly hours to get a weekly plan. You can study without them.',
              past: `Your test date, ${isDate(settings.testDate) ? show(settings.testDate, { dateStyle: 'long' }) : ''}, has passed. Set a new one to get a plan.`,
              today: 'Set a new date if your test has moved.', no_hours: 'Add your weekly study hours to get a weekly plan.' }[plan.status]}</p>
            {form}
          </>}
        </section>

        <div className="standing">
          <section>
            <h2>Readiness</h2>
            {ready.range ? <>
              <p className="big">{ready.range.low} to {ready.range.high}% correct</p>
              <p className="soft">Based on your first answers to {ready.firstAnswers} verified questions, weighted by exam area. The range allows for chance (90% interval). This is not a predicted exam score or a pass prediction.</p>
            </> : <>
              <p>Not enough data. You have {ready.firstAnswers} of 60 first answers.</p>
              <p className="soft">A range needs your first answers to 60 verified questions, with at least 5 in every area.</p>
              <details><summary>What is missing</summary><ul>{needs.map(n => <li key={String(n)}>{n}</li>)}</ul></details>
            </>}
          </section>
          <section>
            <h2>Pace</h2>
            {v.pace.average === null ? <p>Not enough data. Pace needs 10 answers. You have {v.pace.answers}.</p> : <>
              <p className="big">{v.pace.average} seconds per question</p>
              <p>{v.pace.average <= v.pace.target ? 'This is within the exam pace.' : `This is ${v.pace.average - v.pace.target} seconds slower than the exam pace.`}</p></>}
            <p className="soft">{v.pace.average !== null && `Average of your last ${v.pace.answers} answers, without any over 10 minutes. `}Exam pace is {v.pace.target} seconds: {data.exam.items.total} questions in {data.exam.minutes} minutes, with 20 minutes kept in reserve.</p>
          </section>
        </div>
      </div>

      <section>
        <h2 id="mastery">Mastery by area</h2>
        {!data.history.attempts.length ? <p>Your mastery of each exam area appears here once you have 10 answers in it.</p> : <>
        <div className="scroll"><table className="mastery" aria-labelledby="mastery">
          <thead><tr><th scope="col">Area</th><th scope="col">Mastery</th><th scope="col">14-day trend</th></tr></thead>
          <tbody>{v.areas.map(a => <tr key={a.area}><th scope="row">{a.name} <span className="soft">{a.weight}% of exam</span></th>
            <td>{a.mastery === null ? <span className="soft">Not enough data, {a.answers} of 10 answers</span>
              : <span className="level">{percent(a.mastery)}<span className="bar" aria-hidden="true"><i style={{ width: percent(a.mastery) }} /></span></span>}</td>
            <td>{trend(a)}</td></tr>)}</tbody></table></div>
        <p className="soft">Mastery is your share of right answers on verified questions. Recent answers and harder questions count more. The trend compares the last 14 days with the 14 before, and needs 5 answers in each.</p></>}
      </section>

      {later && offer}
    </div>
  )
}
