import { expect, test } from 'bun:test'
import { lastShown, onSaleEarly, type Movie, type Showing, type Theater } from '../src/model.ts'

const movies = [['old', 'The Prestige: 20th Anniversary'], ['now', 'Dune'], ['qa', 'Dune Special Q&A with someone'], ['opera', 'Otello']].map(([id, title]) => ({ id, title }) as Movie)
const at = (movieId: string, date: string, listed = 600, screen = 'laser') => ({ id: `${movieId}${date}${listed}`, movieId, date, listed, screen }) as Showing
const theater = (name: string, ...showings: Showing[]) => ({ id: name, name, scrapedAt: '2026-12-31T22:00:00Z', showings }) as Theater

test('shows every day until over a week has nothing at any theater', () => {
  const a = theater('A', at('now', '2027-01-20'), at('now', '2027-02-03'), at('opera', '2027-04-28'))
  expect(lastShown([a])).toBe('2027-01-20')
  expect(lastShown([a, theater('B', at('now', '2027-01-27'))])).toBe('2027-02-03') // the other theater fills the gap
  expect(lastShown([theater('A', at('now', '2027-01-20'))])).toBe('2027-01-20')
})

test('lists films that start after the gap, soonest first', () => {
  const a = theater('A', at('now', '2027-01-20'), at('opera', '2027-04-28'), at('old', '2027-03-29'), at('old', '2027-03-28', 1100, 'imax'))
  const b = theater('B', at('old', '2027-03-28', 840), at('qa', '2027-04-01'))
  const list = onSaleEarly([a, b], movies)
  expect(list.map((e) => e.movie.id)).toEqual(['old', 'opera']) // Dune plays before then, so its Q&A doesn't count
  expect(list[0].first.listed).toBe(840)
  expect(list[0].places.map((p) => [p.theater.name, p.dates, p.screens])).toEqual([
    ['A', ['2027-03-28', '2027-03-29'], ['imax', 'laser']],
    ['B', ['2027-03-28'], ['laser']],
  ])
  expect(list[0].places[0].showings.map((s) => s.date)).toEqual(['2027-03-28', '2027-03-29'])
})
