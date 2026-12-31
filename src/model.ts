import type { MouseEventHandler } from 'react'

// Best first. This is also the order of rows when sorting by theater.
// 'film' is IMAX 70mm; 'imax' is digital.
export const SCREEN_ORDER = ['dolby', 'film', 'imax', 'prime', 'xl', 'laser', 'digital'] as const
export type Screen = (typeof SCREEN_ORDER)[number]

export type Movie = { id: string; title: string; runtime: number; rating: string; image: string | null; about: About | null }

export type Verdict = 'certified' | 'fresh' | 'rotten'
// From AMC's page for the movie, with the score from Rotten Tomatoes. No score means there aren't enough reviews yet.
export type About = { score: number | null; verdict: Verdict | null; reviews: string | null; genre: string | null; director: string | null; trailer: string | null; synopsis: string | null }

// What clicking a movie does, the same in both views.
export type MovieClicks = (movieId: string) => { onClick: MouseEventHandler; onContextMenu: MouseEventHandler }

export type Showing = {
  id: string
  movieId: string
  date: string // YYYY-MM-DD
  listed: number // minutes after midnight on `date`
  screen: Screen
  is3D: boolean
  openCaption: boolean
  language: string | null // subtitles or dubbing, when AMC lists it
  trailers: boolean
  soldOut: boolean
  seats: { taken: number; total: number } | null
}

export type Theater = { id: string; name: string; area: string; scrapedAt: string; showings: Showing[] }

export type Schedule = { movies: Movie[]; theaters: Theater[] }

export const TRAILER_MINUTES = 25

export const movieStart = (s: Pick<Showing, 'listed' | 'trailers'>) => s.listed + (s.trailers ? TRAILER_MINUTES : 0)

export const movieEnd = (s: Pick<Showing, 'listed' | 'trailers'>, runtime: number) => movieStart(s) + runtime

// Minutes after midnight, so 11pm to 1am is [1380, 1500].
export type TimeWindow = [from: number, to: number]

export const DEFAULT_WINDOW: TimeWindow = [17 * 60, 23 * 60]

// You can watch the whole movie: it really starts after you're free and ends before you're not.
export const fitsWindow = (s: Pick<Showing, 'listed' | 'trailers'>, runtime: number, [from, to]: TimeWindow) =>
  movieStart(s) >= from && movieEnd(s, runtime) <= to

export const percentTaken = (s: Showing) => (s.seats ? Math.round((s.seats.taken / s.seats.total) * 100) : null)

// "Avengers: Doomsday" -> "Avengers", "The Angry Birds Movie 3" -> "Angry Birds Movie 3", but "The Debut" stays.
export function shortTitle(title: string) {
  const main = title.split(':')[0]
  return main.length > 12 ? main.replace(/^The /, '') : main
}

// AMC lists Q&As and early access screenings as movies of their own.
export const plainTitle = (title: string) => title.replace(/ (Special Q&A|Early Access).*/, '')

// What "not interested" remembers. A name rather than an ID, so it covers a movie's special screenings too.
export const filmOf = (title: string) => plainTitle(title).toLowerCase()

// Each film once, in the order given, under its plainest name.
export function onePerFilm(movies: Movie[]) {
  const films = new Map<string, Movie>()
  for (const m of movies) {
    const other = films.get(filmOf(m.title))
    if (!other || m.title.length < other.title.length) films.set(filmOf(m.title), m)
  }
  return [...films.values()]
}

export const seatsUrl = (s: Showing) => `https://www.amctheatres.com/showtimes/${s.id}`

// Minutes can run past 1440 for showings that end after midnight.
export function clock(minutes: number, suffix = true) {
  const m = ((minutes % 1440) + 1440) % 1440
  const h = Math.floor(m / 60)
  const text = `${h % 12 || 12}:${String(m % 60).padStart(2, '0')}`
  return suffix ? `${text}${h < 12 ? 'am' : 'pm'}` : text
}

// The theater's day runs past midnight, so 1am still belongs to the day before.
const DAY_STARTS_AT = 4 * 60

export function theaterNow(now: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/New_York',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(now).map((p) => [p.type, p.value]),
  )
  const date = `${parts.year}-${parts.month}-${parts.day}`
  const minutes = Number(parts.hour) * 60 + Number(parts.minute)
  return minutes < DAY_STARTS_AT ? { date: addDays(date, -1), minutes: minutes + 1440 } : { date, minutes }
}

export function addDays(date: string, days: number) {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export function dayLabel(date: string, today: string) {
  const d = new Date(`${date}T12:00:00Z`)
  const part = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString('en-US', { timeZone: 'UTC', ...o })
  return {
    name: date === today ? 'Today' : part({ weekday: 'short' }),
    date: part({ month: 'short', day: 'numeric' }),
    weekend: [0, 5, 6].includes(d.getUTCDay()),
  }
}

// Movies that haven't started, and which of `days` they start on. It takes two days without a showing to count:
// late at night, one that's been playing for weeks has nothing left until tomorrow.
export function notStarted(showings: Showing[], days: string[]) {
  const starts = new Map<string, number>()
  for (const s of showings) {
    const day = days.indexOf(s.date)
    if (day >= 0) starts.set(s.movieId, Math.min(day, starts.get(s.movieId) ?? Infinity))
  }
  return new Map([...starts].filter(([, day]) => day >= 2))
}

// AMC posts a few advance showings long before the rest of a day's schedule. A short day only counts if no
// full day follows it: the Empire really does close early on New Year's Eve.
export function barelyPosted(showings: Showing[], date: string, enough = 1 / 3) {
  const counts = new Map<string, number>()
  for (const s of showings) counts.set(s.date, (counts.get(s.date) ?? 0) + 1)
  const full = Math.max(...counts.values()) * enough
  return ![...counts].some(([d, n]) => d >= date && n >= full)
}

export type Now = ReturnType<typeof theaterNow>

// Where and when you could still see a film. `starts` and `leaving` go on its picture, and `text` says the rest.
// AMC's weeks start on Friday, and are filled in bit by bit until about the Wednesday before. A movie missing from the next week
// isn't leaving until then: on a Monday, most of the ones that seem to be get another week.
const WEEK_IS_UP = 17 * 60 // on Wednesday
function isLast(t: Theater, date: string) {
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay()
  const friday = addDays(date, (5 - weekday + 7) % 7 || 7)
  const read = theaterNow(new Date(t.scrapedAt))
  const wednesday = addDays(friday, -2)
  return (read.date > wednesday || (read.date === wednesday && read.minutes >= WEEK_IS_UP)) && !barelyPosted(t.showings, friday, 2 / 3)
}

// The table and timeline show every day until this much of a gap, when no theater has anything. AMC sells a few things,
// mostly operas, months ahead. They'd be alone out there, so they go in a list of their own.
const BIG_GAP = 7
export function lastShown(theaters: Theater[]) {
  const dates = [...new Set(theaters.flatMap((t) => t.showings.map((s) => s.date)))].sort()
  return dates.find((date, i) => i === dates.length - 1 || dates[i + 1] > addDays(date, BIG_GAP)) ?? ''
}

export type EarlySale = { movie: Movie; first: Showing; places: { theater: Theater; showings: Showing[]; dates: string[]; screens: Screen[] }[] }

// Films with tickets on sale that don't play at any theater until after that gap, soonest first.
export function onSaleEarly(theaters: Theater[], movies: Movie[]): EarlySale[] {
  const last = lastShown(theaters)
  const films = new Map(movies.map((m) => [m.id, filmOf(m.title)]))
  const soon = new Set(theaters.flatMap((t) => t.showings.filter((s) => s.date <= last).map((s) => films.get(s.movieId))))
  const later = new Set(theaters.flatMap((t) => t.showings.map((s) => s.movieId)).filter((id) => !soon.has(films.get(id))))
  return onePerFilm(movies.filter((m) => later.has(m.id)))
    .map((movie) => {
      const places = theaters
        .map((theater) => ({ theater, showings: theater.showings.filter((s) => films.get(s.movieId) === filmOf(movie.title)).sort((a, b) => a.date.localeCompare(b.date) || a.listed - b.listed) }))
        .filter((p) => p.showings.length > 0)
      const first = places.flatMap((p) => p.showings).sort((a, b) => a.date.localeCompare(b.date) || a.listed - b.listed)[0]
      return { movie, first, places: places.map(({ theater, showings }) => ({
        theater,
        showings,
        dates: [...new Set(showings.map((s) => s.date))].sort(),
        screens: SCREEN_ORDER.filter((screen) => showings.some((s) => s.screen === screen)),
      })) }
    })
    .sort((a, b) => a.first.date.localeCompare(b.first.date) || a.first.listed - b.first.listed)
}

export type WhereAndWhen = { text: string; starts?: string; leaving?: string }
export function whereAndWhen(theaters: Theater[], isFilm: (movieId: string) => boolean, now: Now): WhereAndWhen {
  const at = theaters
    .map((t) => ({ t, dates: t.showings.filter((s) => isFilm(s.movieId) && !isPast(s, now)).map((s) => s.date).sort() }))
    .filter(({ dates }) => dates.length > 0)
  if (at.length === 0) return { text: '' }
  const first = at.map((a) => a.dates[0]).sort()[0]
  const last = at.map((a) => a.dates.at(-1)!).sort().at(-1)!
  const ends = at.every(({ t, dates }) => isLast(t, dates.at(-1)!))
  const day = (date: string) => dayLabel(date, now.date).date
  const starts = first > addDays(now.date, 1) ? day(first) : undefined
  const leaving = !ends || starts ? undefined : last === now.date ? 'Last day' : `Til ${day(last)}`
  const when = starts ? (ends ? (first === last ? 'one day only' : `until ${day(last)}`) : '') : leaving ? '' : 'now playing'
  const where = theaters.length === 1 ? '' : at.length === 1 ? at[0].t.name : `${at.length} theaters`
  const text = [where, when].filter(Boolean).join(' · ')
  return { text: text.charAt(0).toUpperCase() + text.slice(1), starts, leaving }
}

// "Gone" once the movie itself has started: during the trailers you can still make it from across the street.
export const isPast = (s: Showing, now: Now) => s.date < now.date || (s.date === now.date && movieStart(s) < now.minutes)

