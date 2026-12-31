import { useRef } from 'react'
import { dragToReorder } from '../drag.ts'
import { useDimensions } from '../hooks/use-dimensions.ts'
import { useFold } from '../hooks/use-fold.ts'
import { useSlide } from '../hooks/use-slide.ts'
import { barelyPosted, clock, dayLabel, isPast, notStarted, movieEnd, movieStart, percentTaken, type Movie, type MovieClicks, type Now, type Screen, type Showing, type Theater, type WhereAndWhen } from '../model.ts'
import { partOf, PARTS, type Part } from '../parts.ts'
import { isCalm } from '../poof.ts'
import { EarlyRows, type EarlyInList } from './Early.tsx'
import { HiddenRows } from './Hidden.tsx'
import { Still } from './Still.tsx'

export type TimeMode = 'listed' | 'starts' | 'ends'

type Props = {
  days: string[]
  movies: Movie[]
  hidden: Movie[]
  early: EarlyInList
  theaters: Theater[]
  now: Now
  picks: string[]
  fresh: string[]
  onMove: (movieId: string, to: number) => void
  onHide: (movieId: string, dragged: HTMLElement) => void
  only: Screen[]
  timeMode: TimeMode
  part: Part | null // the only part of the day to show
  onPart: (part: Part | null) => void
  movieClicks: MovieClicks
  hiddenClicks: MovieClicks
  about: (movieId: string) => WhereAndWhen
  onOpen: (s: Showing) => void
}

// Every cell has the same four columns, so evenings sit in the same place on every day.
const DAY = 196 // the least a whole day needs to fit its times
const ONE_PART = 59 // and a day cut down to one part

const ONE_CHIP = 28 // with the gap below it
const BAND_EXTRA = 28 // the bar with the theater's name, and the space around its times

// As tall as these chips are in the CSS, one on top of the other.
const stackHeight = (stack: Showing[]) => stack.reduce((sum, s) => sum + (s.trailers ? 25 : 34) + 3, 0)

// Sorted into columns once, because looking through every showing for every cell is slow.
function intoColumns(theaters: Theater[]) {
  const columns = new Map<string, Showing[]>()
  for (const t of theaters) {
    for (const s of t.showings) {
      const key = [t.id, s.movieId, s.date, partOf(s.listed)].join()
      const column = columns.get(key)
      if (column) column.push(s)
      else columns.set(key, [s])
    }
  }
  return (t: Theater, movie: Movie, date: string, part: Part) => columns.get([t.id, movie.id, date, part].join()) ?? []
}

export function WeekGrid({ days, movies, hidden, early, theaters, now, picks, fresh, only, timeMode, part, onPart, movieClicks, hiddenClicks, about, onMove, onHide, onOpen }: Props) {
  const starts = notStarted(theaters.flatMap((t) => t.showings), days)
  const startsAt = new Map(theaters.map((t) => [t.id, notStarted(t.showings, days)]))
  const columnOf = intoColumns(theaters)
  const labels = new Map(days.map((date) => [date, dayLabel(date, now.date)]))
  const ref = useRef<HTMLDivElement>(null)
  const { width } = useDimensions(ref)
  useSlide(ref, 'y', picks, hidden.map((m) => m.id).join())
  const movieWidth = width < 700 ? 116 : 176
  const stillWidth = movieWidth < 150 ? 92 : 64
  const room = width - movieWidth
  // Whole days only, so nothing is cut off mid-column.
  const shown = PARTS.filter((p) => !part || p.id === part)
  const fit = Math.floor(room / (part ? ONE_PART : DAY))
  const dayWidth = room / Math.max(1, Math.min(fit, days.length))
  const press = useFold(ref, part, dayWidth, days.length, movieWidth)

  // When comparing, each theater gets a band across all the days, as tall as its busiest column, with its name on a bar at the top.
  // One where the movie hasn't started always gets a band, to say when it does, even without times in this part of the day.
  const bandsOf = (movie: Movie) => theaters
    .map((t) => ({ theater: t, height: Math.max(startsAt.get(t.id)!.has(movie.id) ? ONE_CHIP : 0, ...days.flatMap((d) => shown.map((p) => stackHeight(columnOf(t, movie, d, p.id))))) }))
    .filter((b) => b.height > 0)

  // Fills the days before a movie starts with an arrow to the first one, so they don't look like days without showings.
  // Clicking it goes to the first day and lights it up, which also points it out when every day is already in view.
  const goToStart = (strip: HTMLElement, day: number) => {
    ref.current?.scrollTo({ left: day * dayWidth, behavior: isCalm() ? 'instant' : 'smooth' })
    const cell = strip.closest('tr')!.cells[day + 1]
    const theater = strip.closest('.cell') // only its own part of the day, when comparing
    const lit = theater ? cell.children[[...theater.parentElement!.children].indexOf(theater)] : cell
    lit.animate([{ backgroundColor: '#4a5268', offset: 0 }, { backgroundColor: '#4a5268', offset: 0.5 }], 1600) // then fades to its own color
  }
  const untilStart = (to: number) => {
    const { name, date } = labels.get(days[to])!
    const width = to * dayWidth - 1 // up to the line where the first day begins
    return (
      <div className="until-start" style={{ width }} onClick={(e) => goToStart(e.currentTarget, to)}>
        {/* Clicks anywhere on the strip count. The button is for the keyboard. */}
        <button style={{ left: movieWidth }}>
          {width > 150 && 'Starts '}{name} {date}
        </button>
        <Squiggle width={width} />
      </div>
    )
  }

  return (
    <div className="grid-scroll" data-reorder ref={ref} style={{ scrollPaddingLeft: movieWidth }}>
      {width > 0 && (
        <table className={part ? 'one-part' : ''} style={{ width: movieWidth + dayWidth * days.length }}>
          <thead>
            <tr>
              <th className="corner" style={{ width: movieWidth }}>
                <span className="visually-hidden">Movie</span>
              </th>
              {days.map((date, i) => {
                const label = labels.get(date)!
                return (
                  <th key={date} scope="col" className={label.weekend ? 'weekend' : ''} style={{ width: dayWidth }}>
                    <div className="date" style={{ left: movieWidth + 6 }}>
                      <strong>{label.name}</strong> {label.date}
                      {theaters.every((t) => barelyPosted(t.showings, date)) && (part ? <em title="More to come" aria-label="more to come">…</em> : <em>more to come</em>)}
                    </div>
                    <span className="parts">
                      {shown.map((p) => {
                        const does = part ? `Only showing ${p.label}. Show the whole day` : `Show only ${p.label}`
                        return <button key={p.id} aria-pressed={part === p.id} aria-label={does} title={does} onClick={(e) => { press(i, e.currentTarget); onPart(part ? null : p.id) }}>{p.label}</button>
                      })}
                    </span>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            <EarlyRows {...early} part="new" columns={days.length} width={width} stillWidth={stillWidth} />
            {movies.map((movie) => {
              const picked = picks.includes(movie.id)
              // Comparing makes rows tall, so movies you didn't pick shrink to their titles.
              const hasTimes = theaters.length === 1 || picks.length === 0 || picked
              const bands = theaters.length > 1 && hasTimes ? bandsOf(movie) : null
              // The movie's title can make the row taller than its bands. The last one fills what's left.
              const toBottom = bands && `calc(100% - ${bands.slice(0, -1).reduce((sum, b) => sum + b.height + BAND_EXTRA, BAND_EXTRA)}px)`
              const start = starts.get(movie.id) ?? 0
              return (
                <tr key={movie.id} data-slide={movie.id} data-movie={picked ? undefined : movie.id} className={picks.length > 0 && !picked ? 'dimmed' : ''}>
                  <th scope="row">
                    <button className="movie" aria-pressed={picked} {...movieClicks(movie.id)} onPointerDown={(e) => dragToReorder(e, 'y', onMove, onHide)}>
                      <Still movie={movie} width={stillWidth} height={44} starts={start > 0 ? labels.get(days[start])!.date : undefined} leaving={about(movie.id).leaving} />
                      <span>
                        <strong>{movie.title}</strong>
                        {fresh.includes(movie.id) && <em className="new">New</em>}
                        <small>{clock(movie.runtime + 720, false).replace(/^12:/, '0:')}{movie.rating && ` · ${movie.rating}`}</small>
                      </span>
                    </button>
                    {bands && <div className="band-labels" aria-hidden="true" style={{ width: room }}>{bands.map((b) => <div key={b.theater.id} style={{ height: b.height + BAND_EXTRA }}><span>{b.theater.name}</span></div>)}</div>}
                  </th>
                  {days.map((date, i) => {
                    return (
                      <td key={date} className={`${labels.get(date)!.weekend ? 'weekend' : ''} ${bands ? 'banded' : ''}`}>
                        {i === 0 && start > 0 && theaters.length === 1 && untilStart(start)}
                        {hasTimes && (bands ?? theaters.map((theater) => ({ theater, height: undefined }))).map(({ theater: t, height }) => {
                          const cell = shown.map((p) => ({ id: p.id, showings: columnOf(t, movie, date, p.id) }))
                          const any = cell.some((p) => p.showings.length > 0)
                          // Some theaters get a movie later than others.
                          const startHere = bands ? startsAt.get(t.id)!.get(movie.id) ?? 0 : 0
                          return (any || height) && (
                            <div key={t.id} className="cell" style={{ minHeight: height, height: t === bands?.at(-1)?.theater ? toBottom! : height }}>
                              {theaters.length > 1 && any && <h3 className="visually-hidden">{t.name}</h3>}
                              {i === 0 && startHere > 0 && untilStart(startHere)}
                              {cell.map((p) => (
                                <div key={p.id}>
                                  {p.showings.map((s) => (
                                    <Chip key={s.id} s={s} movie={movie} mode={timeMode} faded={isPast(s, now) || (only.length > 0 && !only.includes(s.screen))} onOpen={onOpen} />
                                  ))}
                                </div>
                              ))}
                            </div>
                          )
                        })}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
            <EarlyRows {...early} part="rest" columns={days.length} width={width} stillWidth={stillWidth} />
            {hidden.length > 0 && <HiddenRows movies={hidden} clicks={hiddenClicks} columns={days.length} width={width} about={about} />}
          </tbody>
        </table>
      )}
    </div>
  )
}

// A wavy arrow across the whole width. The label sits on top of its start, wherever that has scrolled to.
const WAVE = 8
function Squiggle({ width }: { width: number }) {
  const tip = width - 6 // just short of the line
  const waves = Math.floor((tip - 8) / WAVE)
  const from = tip - 8 - waves * WAVE
  return (
    <svg width={width} height="16" aria-hidden="true">
      <path d={`M${from} 8 q${WAVE / 2} -3.5 ${WAVE} 0 ${`t${WAVE} 0 `.repeat(waves - 1)} L${tip} 8 m-3.5 -3 l3.5 3 l-3.5 3`} />
    </svg>
  )
}

// `chosen` is for a list of times to pick from, where there are no columns to say morning or evening.
export function Chip({ s, movie, mode, faded, chosen, onOpen }: { s: Showing; movie: Movie; mode: TimeMode; faded: boolean; chosen?: boolean; onOpen: (s: Showing) => void }) {
  const minutes = mode === 'listed' ? s.listed : mode === 'starts' ? movieStart(s) : movieEnd(s, movie.runtime)
  const percent = percentTaken(s)
  const tags = [s.is3D && '3D', s.openCaption && 'CC'].filter(Boolean).join(' ')
  return (
    <button
      className={`chip ${s.screen} ${tags ? 'tagged' : ''} ${s.trailers ? '' : 'on-time'} ${s.soldOut ? 'sold-out' : ''} ${faded ? 'faded' : ''}`}
      onClick={() => onOpen(s)}
      aria-pressed={chosen}
      aria-label={`${movie.title}, ${s.screen === 'film' ? 'IMAX 70mm, ' : ''}listed ${clock(s.listed)}, movie starts ${clock(movieStart(s))}, ends ${clock(movieEnd(s, movie.runtime))}${s.soldOut ? ', sold out' : ''}${percent === null ? '' : `, ${percent}% of seats taken`}`}
    >
      {clock(minutes, chosen !== undefined)}
      {tags && <sup>{tags}</sup>}
      {!s.trailers && <small>on time</small>}
      {percent !== null && <i><b style={{ width: `${percent}%` }} /></i>}
    </button>
  )
}
