// Days are the learner's local calendar days, written YYYY-MM-DD. A 23 or 25 hour day still counts as one.
const DAY = 86_400_000
export const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const dayNumber = (day: string) => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y!, m! - 1, d!) / DAY }
export const addDays = (day: string, n: number) => new Date((dayNumber(day) + n) * DAY).toISOString().slice(0, 10)
export const daysBetween = (from: string, to: string) => dayNumber(to) - dayNumber(from)
