import { expect, test } from 'bun:test'
import data from '../src/data/showtimes.json'
import { fillLanes, layoutDay } from '../src/layout.ts'
import { barelyPosted, clock, DEFAULT_WINDOW, fitsWindow, isPast, movieEnd, movieStart, notStarted, shortTitle, theaterNow, whereAndWhen, type Schedule, type Showing, type Theater } from '../src/model.ts'

const { theaters, movies } = data as Schedule
const showings = theaters.flatMap((t) => t.showings)

test('trailers push the real start back 25 minutes', () => {
  const s = { listed: 19 * 60, trailers: true }
  expect(clock(movieStart(s))).toBe('7:25pm')
  expect(clock(movieEnd(s, 151))).toBe('9:56pm')
})

test('no trailers means it starts on time', () => {
  expect(movieStart({ listed: 14 * 60, trailers: false })).toBe(14 * 60)
  expect([...new Set(showings.filter((s) => !s.trailers).map((s) => s.movieId))]).toEqual(['puella-magi-madoka-magica-the-movie-walpurgisnacht-rising-85770'])
})

test('late showings end after midnight', () => {
  expect(clock(movieEnd({ listed: 22 * 60 + 30, trailers: true }, 151))).toBe('1:26am')
})

test('1am belongs to the night before', () => {
  expect(theaterNow(new Date('2026-12-29T06:00:00Z'))).toEqual({ date: '2026-12-28', minutes: 25 * 60 })
  expect(theaterNow(new Date('2026-12-28T17:50:00Z'))).toEqual({ date: '2026-12-28', minutes: 12 * 60 + 50 })
})

test('a showing is not past until its trailers are over', () => {
  const s = showings.find((s) => s.id === '149908253')! // 7:15pm Dolby, Jan 1
  expect(isPast(s, { date: s.date, minutes: 19 * 60 + 35 })).toBe(false)
  expect(isPast(s, { date: s.date, minutes: 19 * 60 + 41 })).toBe(true)
})

test('the 5 to 11 window needs the whole movie to fit', () => {
  const fits = (h: number, m = 0) => fitsWindow({ listed: h * 60 + m, trailers: true }, 151, DEFAULT_WINDOW)
  expect(fits(19)).toBe(true) // 7:25 to 9:56
  expect(fits(16, 45)).toBe(true) // listed before 5, but the movie starts at 5:10
  expect(fits(15, 30)).toBe(false)
  expect(fits(22, 30)).toBe(false) // ends 1:26am
})

const runtimes = new Map(movies.map((m) => [m.id, m.runtime]))
const end = (s: Showing) => movieEnd(s, runtimes.get(s.movieId)!)
const dates = [...new Set(showings.map((s) => s.date))]
const theaterDays = theaters.flatMap((t) => dates.map((date) => t.showings.filter((s) => s.date === date)))

test('every sort places every showing once, with no overlaps in a row', () => {
  for (const sort of ['movie', 'start', 'theater'] as const) {
    for (const day of theaterDays) {
      const { placed, lanes } = layoutDay(day, movies, sort, DEFAULT_WINDOW)
      expect(new Set(placed.map((p) => p.item.id)).size).toBe(day.length)
      for (let i = 0; i < lanes; i++) {
        const row = placed.filter((p) => p.lane === i).map((p) => p.item)
        expect(row.length).toBeGreaterThan(0)
        for (let j = 1; j < row.length; j++) expect(end(row[j - 1])).toBeLessThanOrEqual(row[j].listed)
      }
    }
  }
})

test('sorted by movie, a row never mixes movies', () => {
  for (const day of theaterDays) {
    const { placed, lanes } = layoutDay(day, movies, 'movie', DEFAULT_WINDOW)
    for (let i = 0; i < lanes; i++) expect(new Set(placed.filter((p) => p.lane === i).map((p) => p.item.movieId)).size).toBe(1)
  }
})

test('short titles stay tell-apart-able', () => {
  expect(shortTitle('Avengers: Doomsday')).toBe('Avengers')
  expect(shortTitle('The Angry Birds Movie 3')).toBe('Angry Birds Movie 3')
  expect(shortTitle('The Debut')).toBe('The Debut')
  expect(new Set(movies.map((m) => shortTitle(m.title))).size).toBe(movies.length)
})

test('the data is complete and consistent', () => {
  expect(new Set(showings.map((s) => s.id)).size).toBe(showings.length)
  const ids = new Set(movies.map((m) => m.id))
  expect(showings.every((s) => ids.has(s.movieId))).toBe(true)
  // Dolby and IMAX are one room each: every seat count agrees on its size, and it can't show two movies at once.
  const rooms = theaters.flatMap((t) => [['dolby'], ['film', 'imax'], ['prime']].map((room) => t.showings.filter((s) => room.includes(s.screen))))
  expect(rooms.map((room) => [...new Set(room.flatMap((s) => s.seats?.total ?? []))])).toEqual([[117], [], [], [297], [480], [], [212], [302], []])
  for (const room of rooms) {
    for (const date of new Set(room.map((s) => s.date))) expect(fillLanes(room.filter((s) => s.date === date), end)).toHaveLength(1)
  }
})

test('only the thin days at the end count as barely posted', () => {
  const [harlem, , empire] = theaters
  expect(barelyPosted(empire.showings, '2026-12-31')).toBe(false) // closes early on New Year's Eve
  expect(barelyPosted(empire.showings, '2027-01-12')).toBe(true)
  expect(barelyPosted(harlem.showings, '2027-01-02')).toBe(false)
  expect(barelyPosted(harlem.showings, '2027-01-13')).toBe(true)
})

test('a movie has not started if its first showing is two or more days away', () => {
  const days = ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04']
  const on = (movieId: string, date: string) => ({ movieId, date }) as Showing
  const list = [on('later', '2027-01-04'), on('later', '2027-01-03'), on('playing', '2027-01-01'), on('playing', '2027-01-04'), on('tomorrow', '2027-01-02'), on('gone', '2026-12-30')]
  expect([...notStarted(list, days)]).toEqual([['later', 2]])
})

test('says where and when you could still see a film', () => {
  const now = { date: '2026-12-30', minutes: 18 * 60 } // a Wednesday
  const at = (movieId: string, ...dates: string[]) => dates.map((date) => ({ movieId, date, listed: 19 * 60, trailers: true }) as Showing)
  const week = ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']
  const full = week.flatMap((d) => at('filler', ...Array(9).fill(d)))
  const theater = (name: string, dates: string[], scrapedAt = '2026-12-30T17:30:00-05:00') => ({ name, scrapedAt, showings: [...full, ...at('it', ...dates)] }) as Theater
  const about = (...theaters: Theater[]) => whereAndWhen(theaters, (id) => id === 'it', now)

  expect(about(theater('A', week))).toEqual({ text: 'Now playing' })
  expect(about(theater('A', week), theater('B', []))).toEqual({ text: 'A · now playing' })
  expect(about(theater('A', ['2027-01-09']))).toEqual({ text: '', starts: 'Jan 9' })
  expect(about(theater('A', []))).toEqual({ text: '' })

  expect(about(theater('A', ['2026-12-30', '2026-12-31']))).toEqual({ text: '', leaving: 'Til Dec 31' })
  expect(about(theater('A', ['2026-12-30']))).toEqual({ text: '', leaving: 'Last day' })
  expect(about(theater('A', ['2026-12-30']), theater('B', week))).toEqual({ text: '2 theaters · now playing' })
  // Friday's week might not have been up yet when this was read.
  expect(about(theater('A', ['2026-12-31'], '2026-12-30T10:00:00-05:00'))).toEqual({ text: 'Now playing' })
  // And the week after that isn't.
  expect(about(theater('A', ['2026-12-30', '2027-01-02']))).toEqual({ text: 'Now playing' })
})
