import { addDays, theaterNow, type Schedule } from '../src/model.ts'

// AMC removed under 2% of showings in the busiest gap we've seen, so losing a fifth means pages were misread.
const KEPT = 0.8

export function refreshProblems(before: Schedule, after: Schedule) {
  const problems: string[] = []
  for (const old of before.theaters) {
    const now = after.theaters.find((t) => t.id === old.id)
    if (!now || Date.parse(now.scrapedAt) <= Date.parse(old.scrapedAt)) {
      problems.push(`${old.name} wasn't read`)
      continue
    }
    // From tomorrow on: today's showings drop off the page as they start.
    const today = theaterNow(new Date(now.scrapedAt)).date
    const weekEnd = addDays(today, 7)
    for (const [when, test] of [['the next 7 days', (d: string) => d > today && d <= weekEnd], ['later days', (d: string) => d > weekEnd]] as const) {
      const count = (t: typeof now) => t.showings.filter((s) => test(s.date)).length
      if (count(now) < count(old) * KEPT) problems.push(`${old.name}: ${when} went from ${count(old)} showings to ${count(now)}`)
    }
    if (old.showings.some((s) => s.seats) && !now.showings.some((s) => s.seats)) problems.push(`${old.name} has no seat counts`)
  }
  return problems
}
