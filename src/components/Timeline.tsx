import * as d3 from 'd3'
import { useRef } from 'react'
import { dragToReorder } from '../drag.ts'
import { useDimensions } from '../hooks/use-dimensions.ts'
import { useSlide } from '../hooks/use-slide.ts'
import { SCREENS } from '../images.ts'
import { busiest, layoutDay, type Sort } from '../layout.ts'
import { barelyPosted, clock, dayLabel, fitsWindow, isPast, movieEnd, movieStart, notStarted, percentTaken, shortTitle, type Movie, type MovieClicks, type Now, type Screen, type Showing, type Theater, type TimeWindow, type WhereAndWhen } from '../model.ts'
import { Emblem } from './Emblem.tsx'
import { EarlyTile, NewEarly, type EarlyInList } from './Early.tsx'
import { HiddenInRail } from './Hidden.tsx'
import { Still } from './Still.tsx'
import { WindowSlider } from './WindowSlider.tsx'

type Props = {
  days: string[]
  movies: Movie[]
  hidden: Movie[]
  early: EarlyInList
  theaters: Theater[]
  now: Now
  hours: [from: number, to: number]
  picks: string[]
  fresh: string[]
  onMove: (movieId: string, to: number) => void
  onHide: (movieId: string, dragged: HTMLElement) => void
  only: Screen[]
  sort: Sort
  timeWindow: TimeWindow
  onWindow: (value: TimeWindow) => void
  movieClicks: MovieClicks
  hiddenClicks: MovieClicks
  about: (movieId: string) => WhereAndWhen
  onOpen: (s: Showing) => void
}

const LABEL_WIDTH = 106 // fits the longest theater name, so comparing doesn't move the clock
const DATE_LINE = 32 // when comparing, the date heads a strip above its theaters
const BAND_GAP = 10
const GROUP_GAP = 4
const SKIPPED = 76 // days in a row without showings
const NOTE_WIDTH = 170 // bars that start before this would run into the note about missing times
const RIGHT_GAP = 16 // room for half a slider handle

export function Timeline(props: Props) {
  const { days, movies, theaters, now, hidden, early, picks, fresh, onMove, onHide, movieClicks, hiddenClicks, about } = props
  const starts = notStarted(theaters.flatMap((t) => t.showings), days)
  const ref = useRef<HTMLDivElement>(null)
  const rail = useRef<HTMLDivElement>(null)
  useSlide(rail, 'x', picks, hidden.map((m) => m.id).join())
  const { width } = useDimensions(ref)

  return (
    <div className="timeline">
      <div className="rail" ref={rail} data-reorder role="group" aria-label="Movies to show">
        {early.fresh.map((e) => <NewEarly key={e.movie.id} sale={e} today={early.today} width={56} height={34} onOpen={early.onOpen} />)}
        {movies.map((m) => (
          <button key={m.id} data-slide={m.id} data-movie={picks.includes(m.id) ? undefined : m.id} className="movie" aria-pressed={picks.includes(m.id)} {...movieClicks(m.id)} onPointerDown={(e) => dragToReorder(e, 'x', onMove, onHide)}>
            <Still movie={m} width={56} height={34} starts={starts.has(m.id) ? dayLabel(days[starts.get(m.id)!], now.date).date : undefined} leaving={about(m.id).leaving} />
            <strong>{m.title}</strong>
            {fresh.includes(m.id) && <em className="new">New</em>}
          </button>
        ))}
        <EarlyTile list={early.list} onList={early.onList} />
        {hidden.length > 0 && <HiddenInRail movies={hidden} clicks={hiddenClicks} />}
      </div>
      <div className="timeline-scroll" ref={ref}>
        {width > 0 && <Days {...props} width={width} />}
      </div>
    </div>
  )
}

// The table's wavy arrow, pointing down to the next day with showings.
const WAVE = 8
function SquiggleDown({ height }: { height: number }) {
  const tip = height - 6 // just short of the line
  const waves = Math.floor((tip - 12) / WAVE)
  const from = tip - 4 - waves * WAVE
  return (
    <svg width="16" height={height} aria-hidden="true">
      <path d={`M8 ${from} q-3.5 ${WAVE / 2} 0 ${WAVE} ${`t0 ${WAVE} `.repeat(waves - 1)} L8 ${tip} m-3 -3.5 l3 3.5 l3 -3.5`} />
    </svg>
  )
}

// Days in a row with nothing to show, once there are a few, become one. Otherwise a movie that's weeks away starts with a screen of blanks.
const FEW = 3
function inRuns<Row extends { bands: { placed: unknown[] }[] }>(rows: Row[]) {
  const isEmpty = (row: Row) => row.bands.every((b) => b.placed.length === 0)
  const runs: Row[][] = []
  for (const row of rows) {
    const last = runs.at(-1)
    if (last && isEmpty(row) && isEmpty(last[0])) last.push(row)
    else runs.push([row])
  }
  return runs.flatMap((run) => (run.length < FEW ? run.map((row) => [row]) : [run]))
}

function Days({ days, movies, theaters, now, hours: [from, to], picks, only, sort, timeWindow, onWindow, onOpen, width }: Props & { width: number }) {
  const comparing = theaters.length > 1
  const byId = new Map(movies.map((m) => [m.id, m]))
  const end = (s: Showing) => movieEnd(s, byId.get(s.movieId)!.runtime)
  const x = d3.scaleLinear().domain([from, to]).range([0, width - LABEL_WIDTH - RIGHT_GAP])
  const hourStep = x(from + 60) < 44 ? 120 : 60
  const hours = d3.range(Math.ceil(from / hourStep) * hourStep, to, hourStep)

  const fits = (s: Showing) => fitsWindow(s, byId.get(s.movieId)!.runtime, timeWindow)
  const highlighted = (s: Showing) => byId.has(s.movieId) && (picks.length === 0 || picks.includes(s.movieId)) && (only.length === 0 || only.includes(s.screen))

  const rows = days.map((date) => ({
    date,
    bands: theaters.map((theater) => {
      const shown = theater.showings.filter((s) => s.date === date && highlighted(s))
      const unposted = barelyPosted(theater.showings, date)
      const note = shown.length > 0 ? '' : unposted ? 'Not posted yet' : 'Not showing'
      return { theater, note, unposted, overlap: busiest(shown, end), ...layoutDay(shown, movies, only.length > 0 ? 'theater' : sort, timeWindow) }
    }),
  }))
  // Bars slim down as movies overlap, so several days still fit on screen. This uses the overlap
  // rather than the row count, so changing the sort moves the bars without resizing them.
  const most = d3.max(rows, (r) => d3.sum(r.bands, (b) => b.overlap)) ?? 0
  const size = most > 5 ? 'dense' : most > 2 ? 'compact' : 'roomy'
  const laneHeight = { dense: 21, compact: 30, roomy: 46 }[size]
  const barHeight = laneHeight - (size === 'dense' ? 2 : 4)

  return (
    <>
      <div className="hours" style={{ marginLeft: LABEL_WIDTH, boxShadow: `${-LABEL_WIDTH}px 0 0 var(--bg)` }}>
        {hours.map((h) => (
          <span key={h} style={{ left: x(h) }}>{clock(h).replace(':00', '')}</span>
        ))}
        <WindowSlider value={timeWindow} domain={[from, to]} x={x} onChange={onWindow} />
      </div>
      {inRuns(rows).map((run, i, runs) => {
        if (run.length > 1) {
          // Up to the next day with something, or after the last one.
          const next = runs[i + 1]?.[0] ?? runs[i - 1]?.[0]
          const label = next && dayLabel(next.date, now.date)
          return (
            <section key={run[0].date} className="day skipped">
              {runs[i + 1] && <SquiggleDown height={SKIPPED} />}
              <p>No showings{label && ` ${runs[i + 1] ? 'until' : 'after'} ${label.name} ${label.date}`}</p>
            </section>
          )
        }
        const [{ date, bands }] = run
        const label = dayLabel(date, now.date)
        const heights = bands.map((b) => Math.max(comparing ? 22 : 0, b.lanes * laneHeight + Math.max(0, b.groups - 1) * GROUP_GAP))
        const tops = bands.map((_, i) => d3.sum(heights.slice(0, i)) + i * BAND_GAP + 4 + (comparing ? DATE_LINE : 0))
        const height = tops[tops.length - 1] + heights[heights.length - 1] + (comparing ? 6 : 2)
        return (
          <section key={date} className={`day ${comparing ? 'comparing' : ''} ${label.weekend ? 'weekend' : ''}`} style={{ height }} aria-label={`${label.name} ${label.date}`}>
            <h2 style={comparing ? undefined : { width: LABEL_WIDTH }}><strong>{label.name}</strong> <span>{label.date}</span></h2>
            {comparing && (
              <div className="band-names" style={{ width: LABEL_WIDTH }}>
                {bands.map((b, i) => <div key={b.theater.id} style={{ top: tops[i], height: heights[i] }}><span>{b.theater.name}</span></div>)}
              </div>
            )}
            <div className="track">
              <span className="window-band" style={{ left: x(timeWindow[0]), width: x(timeWindow[1]) - x(timeWindow[0]) }} />
              {!comparing && bands[0].unposted && <span className={`unposted ${bands[0].placed.some((p) => x(p.item.listed) < NOTE_WIDTH) ? 'at-end' : ''}`}>Most times not posted yet</span>}
              {hours.map((h) => <span key={h} className="gridline" style={{ left: x(h) }} />)}
              {comparing && bands.map((b, i) => (
                <div key={b.theater.id}>
                  {i > 0 && <span className="band-line" style={{ top: tops[i] - BAND_GAP / 2 }} />}
                  {b.note && <span className="band-note" style={{ top: tops[i], left: x(timeWindow[0]) + 8 }}>{b.note}</span>}
                </div>
              ))}
              {bands.flatMap((b, i) => b.placed.map((p) => ({ ...p, theater: b.theater, bandTop: tops[i] }))).map(({ item: s, lane, group, theater, bandTop }) => {
                const movie = byId.get(s.movieId)!
                const barWidth = x(end(s)) - x(s.listed) - 2
                const trailerWidth = x(movieStart(s)) - x(s.listed)
                const percent = percentTaken(s)
                return (
                  <button
                    key={s.id}
                    className={`bar ${s.screen} ${size} ${s.soldOut ? 'sold-out' : ''} ${isPast(s, now) ? 'faded' : fits(s) ? '' : 'outside'}`}
                    style={{ left: x(s.listed), width: barWidth, top: bandTop + lane * laneHeight + group * GROUP_GAP, height: barHeight }}
                    onClick={() => onOpen(s)}
                    aria-label={`${movie.title}, ${comparing ? `${theater.name}, ` : ''}${SCREENS[s.screen].name}, listed ${clock(s.listed)}, movie starts ${clock(movieStart(s))}, ends ${clock(end(s))}${s.soldOut ? ', sold out' : ''}`}
                  >
                    {s.trailers && (
                      <span className="trailers" style={{ width: trailerWidth }}>
                        <Emblem screen={s.screen} room={trailerWidth - 6} />
                      </span>
                    )}
                    <span className="feature">
                      {size === 'roomy' && barWidth > 200 && <Still movie={movie} width={46} height={32} />}
                      <span className="text">
                        <strong>{size === 'dense' ? shortTitle(movie.title) : movie.title}</strong>
                        <span className="times">
                          {clock(movieStart(s), false)}–{clock(end(s), false)}
                          {!s.trailers && <span className="extra">no trailers</span>}
                          {!s.trailers && <Emblem screen={s.screen} room={26} />}
                          {s.soldOut ? <span className="extra">sold out</span> : barWidth > 130 && percent !== null && <span className="extra">{percent}%</span>}
                        </span>
                      </span>
                    </span>
                  </button>
                )
              })}
              {date === now.date && now.minutes >= from && now.minutes <= to && <span className="now" style={{ left: x(now.minutes) }} />}
            </div>
          </section>
        )
      })}
    </>
  )
}
