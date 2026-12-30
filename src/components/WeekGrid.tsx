import { useRef } from 'react'
import { dragToReorder } from '../drag.ts'
import { useDimensions } from '../hooks/use-dimensions.ts'
import { useSlide } from '../hooks/use-slide.ts'
import { barelyPosted, clock, dayLabel, isPast, movieEnd, movieStart, percentTaken, type Movie, type MovieClicks, type Now, type Screen, type Showing, type Theater } from '../model.ts'
import { HiddenRows } from './Hidden.tsx'
import { Still } from './Still.tsx'

export type TimeMode = 'listed' | 'starts' | 'ends'

type Props = {
  days: string[]
  movies: Movie[]
  hidden: Movie[]
  theaters: Theater[]
  now: Now
  picks: string[]
  fresh: string[]
  onMove: (movieId: string, to: number) => void
  onHide: (movieId: string, dragged: HTMLElement) => void
  only: Screen[]
  timeMode: TimeMode
  movieClicks: MovieClicks
  hiddenClicks: MovieClicks
  onOpen: (s: Showing) => void
}

// Every cell has the same four columns, so evenings sit in the same place on every day.
const PARTS = [
  { label: 'am', until: 12 * 60 },
  { label: '12–5', until: 17 * 60 },
  { label: '5–9', until: 21 * 60 },
  { label: '9+', until: Infinity },
]
const partOf = (s: Showing) => PARTS.findIndex((p) => s.listed < p.until)

export function WeekGrid({ days, movies, hidden, theaters, now, picks, fresh, only, timeMode, movieClicks, hiddenClicks, onMove, onHide, onOpen }: Props) {
  const showings = theaters.flatMap((t) => t.showings)
  const ref = useRef<HTMLDivElement>(null)
  const { width } = useDimensions(ref)
  useSlide(ref, 'y', picks, hidden.map((m) => m.id).join())
  const movieWidth = width < 700 ? 116 : 176
  const stillWidth = movieWidth < 150 ? 92 : 64
  const room = width - movieWidth
  // Whole days only, so nothing is cut off mid-column.
  const dayWidth = room / Math.max(1, Math.floor(room / 196))

  return (
    <div className="grid-scroll" data-reorder ref={ref} style={{ scrollPaddingLeft: movieWidth }}>
      {width > 0 && (
        <table style={{ width: movieWidth + dayWidth * days.length }}>
          <thead>
            <tr>
              <th className="corner" style={{ width: movieWidth }}>
                <span className="visually-hidden">Movie</span>
              </th>
              {days.map((date) => {
                const label = dayLabel(date, now.date)
                return (
                  <th key={date} scope="col" className={label.weekend ? 'weekend' : ''} style={{ width: dayWidth }}>
                    <strong>{label.name}</strong> {label.date}
                    {theaters.every((t) => barelyPosted(t.showings, date)) && <em>more to come</em>}
                    <span className="parts">{PARTS.map((p) => <span key={p.label}>{p.label}</span>)}</span>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {movies.map((movie) => {
              const picked = picks.includes(movie.id)
              const first = showings.find((s) => s.movieId === movie.id && s.date >= days[0])?.date
              return (
                <tr key={movie.id} data-slide={movie.id} data-movie={picked ? undefined : movie.id} className={picks.length > 0 && !picked ? 'dimmed' : ''}>
                  <th scope="row">
                    <button className="movie" aria-pressed={picked} {...movieClicks(movie.id)} onPointerDown={(e) => dragToReorder(e, 'y', onMove, onHide)}>
                      <Still movie={movie} width={stillWidth} height={44} />
                      <span>
                        <strong>{movie.title}</strong>
                        {fresh.includes(movie.id) && <em className="new">New</em>}
                        <small>{clock(movie.runtime + 720, false).replace(/^12:/, '0:')}{movie.rating && ` · ${movie.rating}`}</small>
                        {first && first > now.date && <small className="from">from {dayLabel(first, now.date).name} {dayLabel(first, now.date).date}</small>}
                      </span>
                    </button>
                  </th>
                  {days.map((date) => {
                    return (
                      <td key={date} className={dayLabel(date, now.date).weekend ? 'weekend' : ''}>
                        {/* Comparing makes rows tall, so movies you didn't pick shrink to their titles. */}
                        {(theaters.length === 1 || picks.length === 0 || picked) && theaters.map((t) => {
                          const cell = t.showings.filter((s) => s.movieId === movie.id && s.date === date)
                          return cell.length > 0 && (
                            <div key={t.id} className="cell">
                              {theaters.length > 1 && <h3>{t.name}</h3>}
                              {PARTS.map((p, i) => (
                                <div key={p.label}>
                                  {cell.filter((s) => partOf(s) === i).map((s) => (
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
            {hidden.length > 0 && <HiddenRows movies={hidden} clicks={hiddenClicks} columns={days.length} stillWidth={stillWidth} />}
          </tbody>
        </table>
      )}
    </div>
  )
}

function Chip({ s, movie, mode, faded, onOpen }: { s: Showing; movie: Movie; mode: TimeMode; faded: boolean; onOpen: (s: Showing) => void }) {
  const minutes = mode === 'listed' ? s.listed : mode === 'starts' ? movieStart(s) : movieEnd(s, movie.runtime)
  const percent = percentTaken(s)
  const tags = [s.is3D && '3D', s.openCaption && 'CC'].filter(Boolean).join(' ')
  return (
    <button
      className={`chip ${s.screen} ${tags ? 'tagged' : ''} ${s.trailers ? '' : 'on-time'} ${s.soldOut ? 'sold-out' : ''} ${faded ? 'faded' : ''}`}
      onClick={() => onOpen(s)}
      aria-label={`${movie.title}, ${s.screen === 'film' ? 'IMAX 70mm, ' : ''}listed ${clock(s.listed)}, movie starts ${clock(movieStart(s))}, ends ${clock(movieEnd(s, movie.runtime))}${s.soldOut ? ', sold out' : ''}${percent === null ? '' : `, ${percent}% of seats taken`}`}
    >
      {clock(minutes, false)}
      {tags && <sup>{tags}</sup>}
      {!s.trailers && <small>on time</small>}
      {percent !== null && <i><b style={{ width: `${percent}%` }} /></i>}
    </button>
  )
}
