import { expect, test } from 'bun:test'
import { refreshProblems } from '../scripts/refresh.ts'
import { addDays, type Schedule, type Showing } from '../src/model.ts'

const showing = (date: string, i: number) => ({ id: `${date}-${i}`, date, seats: i ? null : { taken: 1, total: 100 } }) as Showing
const schedule = (read: string, days: number, perDay = 10): Schedule => ({
  movies: [],
  theaters: [{ id: 'a', name: 'A', area: '', scrapedAt: `${read}T14:00:00Z`, showings: Array.from({ length: days }, (_, d) => Array.from({ length: perDay }, (_, i) => showing(addDays(read, d), i))).flat() }],
})
const before = schedule('2026-12-30', 21)

test('an ordinary refresh is fine, even days later', () => {
  expect(refreshProblems(before, schedule('2026-12-31', 21))).toEqual([])
  expect(refreshProblems(before, schedule('2027-01-05', 21, 9))).toEqual([])
})

test('a refresh that is missing something is not', () => {
  expect(refreshProblems(before, before)).toEqual(["A wasn't read"])
  expect(refreshProblems(before, { movies: [], theaters: [] })).toEqual(["A wasn't read"])
  expect(refreshProblems(before, schedule('2026-12-31', 3))).toEqual(['A: the next 7 days went from 70 showings to 20', 'A: later days went from 120 showings to 0'])
  const noSeats = schedule('2026-12-31', 21)
  for (const s of noSeats.theaters[0].showings) s.seats = null
  expect(refreshProblems(before, noSeats)).toEqual(['A has no seat counts'])
})
