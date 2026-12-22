import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { counts, nextDue, previews, queue, RATINGS, review, showDay } from '../../core/cards'
import { localDay } from '../../core/dates'
import type { AreaId, Flashcard, Rating } from '../../core/types'
import { pageLabel, type ViewProps } from '../view'
import './cards.css'

const NEW_PER_DAY = 10
const LABEL: Record<Rating, string> = { again: 'Again', hard: 'Hard', good: 'Good', easy: 'Easy' }
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export function CardsView({ data, go, onHistory }: ViewProps) {
  const { flashcards, history, settings } = data
  const [area, setArea] = useState<AreaId | ''>('')
  const [now, setNow] = useState(() => new Date())
  // The card on screen stays put until it is rated, even if the queue changes behind it.
  const [current, setCurrent] = useState<string | undefined>(() => queue(flashcards, history, now, NEW_PER_DAY, undefined, settings.testDate)[0]?.id)
  const [shown, setShown] = useState(false)
  const [seen, setSeen] = useState<string[]>([])
  const [error, setError] = useState('')
  const [slow, setSlow] = useState(false)
  // The card being saved, and whether the learner has already asked for the next answer.
  const saving = useRef<string | null>(null), ahead = useRef(false)
  const focus = useRef<'front' | 'back' | null>(null)
  const front = useRef<HTMLHeadingElement>(null), back = useRef<HTMLHeadingElement>(null), end = useRef<HTMLHeadingElement>(null)

  const ready = useMemo(() => flashcards.filter(c => c.status === 'verified'), [flashcards])
  const scope = area || undefined
  const card = ready.find(c => c.id === current)
  const left = queue(flashcards, history, now, NEW_PER_DAY, scope, settings.testDate)
  const count = counts(flashcards, history, now, NEW_PER_DAY, scope, settings.testDate)
  const elsewhere = area && !card ? queue(flashcards, history, now, NEW_PER_DAY, undefined, settings.testDate).length : 0
  const finished = seen.filter(id => !left.some(c => c.id === id) && (!area || ready.find(c => c.id === id)?.area === area)).length

  // What is on screen now, for a save that ends after the learner has changed the area.
  const screen = useRef({ current, scope })
  screen.current = { current, scope }

  const choose = (next: AreaId | '') => {
    const at = new Date()
    setArea(next); setNow(at); setShown(false); setError(''); ahead.current = false
    setCurrent(queue(flashcards, history, at, NEW_PER_DAY, next || undefined, settings.testDate)[0]?.id)
  }
  const show = () => {
    // Until the rating is saved the old card is still on screen, so this asks for the answer to the next one.
    if (saving.current === current) { ahead.current = true; return }
    focus.current = 'back'; setNow(new Date()); setShown(true)
  }
  const rate = async (c: Flashcard, rating: Rating) => {
    // A second press on the same card is not a second rating.
    if (saving.current) return
    saving.current = c.id; ahead.current = false; setError('')
    const at = new Date(), late = setTimeout(() => setSlow(true), 400)
    try {
      const h = await window.idfx.reviewCard(review(history.cards[c.id], c.id, rating, at, settings.testDate), rating)
      // Drawn at once. Otherwise a key could arrive after the save but before the next card, and act on the old one.
      flushSync(() => {
        onHistory(h); setSeen(s => s.includes(c.id) ? s : [...s, c.id])
        if (screen.current.current !== c.id) return
        const rest = queue(flashcards, h, at, NEW_PER_DAY, screen.current.scope, settings.testDate)
        // Avoid the same card twice in a row while another is left.
        const next = rest.find(x => x.id !== c.id) ?? rest[0]
        setNow(at); setCurrent(next?.id); setShown(!!next && ahead.current); focus.current = next && ahead.current ? 'back' : 'front'
      })
    } catch { setError('Your rating was not saved. Another program may be using the progress file. Rate the card again in a moment.') }
    clearTimeout(late); setSlow(false); saving.current = null; ahead.current = false
  }

  // The pressed button is gone after each step, so focus moves to what replaced it. This runs before the browser
  // can deliver another key. In a normal effect, a fast key press came first and the focus was lost.
  const since = useRef(0)
  useLayoutEffect(() => {
    if (!focus.current) return
    const to = focus.current === 'back' ? back.current : front.current ?? end.current
    to?.focus({ preventScroll: true })
    // In a small window the card does not fit, so each step starts at its own text. Otherwise the ratings are always in view.
    if (dock.current && getComputedStyle(dock.current).position === 'static' && document.documentElement.scrollHeight > innerHeight) to?.scrollIntoView()
    else if (focus.current === 'front') window.scrollTo(0, 0)
    focus.current = null; since.current = performance.now()
  })
  const dock = useRef<HTMLDivElement>(null)
  // Show answer and the ratings share one place, so the second half of a double click must not press what just appeared.
  const stray = (e: React.MouseEvent) => e.detail > 1 && e.timeStamp - since.current < 300

  const keys = useRef<(e: KeyboardEvent) => void>(() => {})
  keys.current = e => {
    if (!card || e.defaultPrevented || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return
    const on = e.target instanceof Element ? e.target : null
    if (on?.closest('input, select, textarea, dialog')) return
    // A button elsewhere, such as the navigation, keeps its own keys. The empty page counts as the card.
    const control = on?.closest('button, a, summary'), ours = !control || !!control.closest('.flash, .dock')
    const rating = RATINGS[Number(e.key) - 1]
    if ((e.key === ' ' || e.key === 'Enter') && ours && (!shown || saving.current === card.id)) { e.preventDefault(); show() }
    else if (rating && shown && ours) { e.preventDefault(); void rate(card, rating) }
  }
  useEffect(() => {
    const press = (e: KeyboardEvent) => keys.current(e)
    document.addEventListener('keydown', press)
    return () => document.removeEventListener('keydown', press)
  }, [])

  // Left open at the end of the queue, the screen catches up when the learner comes back to it.
  useEffect(() => {
    if (current) return
    const wake = () => { const at = new Date(); setNow(at); setCurrent(queue(flashcards, history, at, NEW_PER_DAY, scope, settings.testDate)[0]?.id) }
    window.addEventListener('focus', wake)
    return () => window.removeEventListener('focus', wake)
  }, [current, flashcards, history, scope])

  if (!ready.length) return <div className="page cards"><h1>Flashcards</h1>
    <p>No flashcards are ready yet. A card appears here once it has been checked against a source.</p>
    <button className="primary" onClick={() => go('lessons')}>Go to lessons</button></div>

  const today = localDay(now), areaName = data.exam.areas.find(a => a.id === area)?.name
  const next = card ? null : nextDue(flashcards, history, now, NEW_PER_DAY, scope, settings.testDate)
  const when = card && shown ? previews(history.cards[card.id], card.id, now, settings.testDate) : null
  const inArea = ready.some(c => !area || c.area === area)

  const all = <div className="actions">
    {elsewhere > 0 && <button className="primary" onClick={() => { focus.current = 'front'; choose('') }}>Study all areas</button>}
    <button className={elsewhere ? '' : 'primary'} onClick={() => go('today')}>Back to Today</button></div>

  return <div className="page cards">
    <header>
      <h1>Flashcards</h1>
      <div className="filter"><label htmlFor="card-area">Content area</label>
        <select id="card-area" value={area} onChange={e => choose(e.target.value as AreaId | '')}>
          <option value="">All areas</option>{data.exam.areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
    </header>

    {card ? <>
      <div className="sitting">
        <progress aria-label="Cards finished this sitting" max={finished + left.length} value={finished} />
        <p role="status">{finished} finished this sitting, {left.length} left<span className="soft">: {count.due} due, {count.new} new, {count.learning} still learning</span></p>
      </div>
      <article className="flash" aria-label="Flashcard">
        <p className="soft">{data.exam.areas.find(a => a.id === card.area)?.name}</p>
        <h2 ref={front} tabIndex={-1} className="front">{card.front}</h2>
        {shown && <div className="back">
          <h3 ref={back} tabIndex={-1} className="soft">Answer</h3>
          <p className="answer">{card.back}</p>
          <h3 className="soft">Source</h3>
          <ul>{card.sources.map(s => <li key={s.title + s.page}>{s.title}{s.edition && `, ${s.edition}`}{s.page && `, ${pageLabel(s.page)}`}{s.url && <> <button className="link" onClick={() => void window.idfx.openSource(s.url!)}>Open in browser</button></>}</li>)}</ul>
        </div>}
      </article>
      {/* One place for the next step. Its three rows keep their height, so nothing moves between cards. */}
      <div ref={dock} className="dock">
        {when ? <fieldset className="rate"><legend>How well did you recall it?</legend>
          <div>{RATINGS.map((r, i) => <button key={r} aria-keyshortcuts={String(i + 1)} onClick={e => { if (!stray(e)) void rate(card, r) }}><b>{LABEL[r]}</b><span className="soft">{when[r]}</span></button>)}</div></fieldset>
          : <div className="rate"><p className="ask">Recall the answer before you look.</p>
            <div><button className="primary" aria-keyshortcuts="Space Enter" onClick={e => { if (!stray(e)) show() }}>Show answer</button></div></div>}
        <div className="say">{error ? <p role="alert" className="bad">{error}</p>
          : slow ? <p role="status">Saving your rating</p>
            : <p className="soft">{when ? 'Each time is when the card comes back. Choose Again if you missed it. Keys 1 to 4 work too, from left to right.' : 'Space or Enter'}</p>}</div>
      </div>
    </>
      : !inArea ? <section className="done"><p role="status">No flashcards for {areaName} yet. Choose another area.</p>{all}</section>
        : <section className="done">
          <h2 ref={end} tabIndex={-1}>{finished ? `Done. You finished ${plural(finished, 'card')} this sitting.` : 'Nothing is due right now'}</h2>
          {next ? <p role="status">Your next cards are due {showDay(next.day, today)}: {[next.due && plural(next.due, 'review'), next.new && plural(next.new, 'new card')].filter(Boolean).join(' and ')}{area && ` in ${areaName}`}.</p>
            : <p role="status">There are no more cards to schedule.</p>}
          <p className="soft">You start up to {NEW_PER_DAY} new cards a day across all areas. Reviews are spaced so that you should recall about 9 in 10.{settings.testDate && settings.testDate > today && ' None are scheduled after your test date.'}</p>
          {elsewhere > 0 && <p>{plural(elsewhere, 'card')} in other areas {elsewhere === 1 ? 'is' : 'are'} ready now.</p>}
          {all}
        </section>}
  </div>
}
