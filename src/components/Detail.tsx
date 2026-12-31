import { useEffect, useRef, useState } from 'react'
import { CERTIFIED_FRESH, poster, REAL_D_LOGO, SCREENS } from '../images.ts'
import { clock, dayLabel, movieEnd, movieStart, percentTaken, plainTitle, seatsUrl, type EarlySale, type Movie, type Showing } from '../model.ts'
import { isCalm } from '../poof.ts'
import { Formats } from './Early.tsx'
import { Chip } from './WeekGrid.tsx'

const ALT = /Mac/.test(navigator.platform) ? '⌥' : 'Alt'

type Props = { s: Showing; note?: string; movie: Movie; today: string; theater: string; asOf: string; hidden: boolean; early?: EarlySale; onChoose: (s: Showing) => void; onHide: () => void; onClose: () => void }

// The whole poster, beside what the movie is and this showing of it. On a narrow screen the poster goes on top.
export function Detail({ s, note, movie, today, theater, asOf, hidden, early, onChoose, onHide, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const image = poster(movie, 640)
  useEffect(() => {
    // No close() on cleanup: it would fire onClose, and unmounting removes the dialog anyway.
    if (!ref.current?.open) ref.current?.showModal()
  }, [])

  return (
    <dialog ref={ref} className={early ? 'with-times' : undefined} onClose={onClose} onClick={(e) => e.target === e.currentTarget && onClose()} aria-label={movie.title}>
      <div className="detail">
        <div className="poster">{image ? <img src={image} alt="" /> : <span>{movie.title[0]}</span>}</div>
        <button className="close" onClick={onClose} aria-label="Close">×</button>
        <div className="info">
          <About movie={movie} hidden={hidden} onHide={onHide} />
          <ThisShowing s={s} note={note} movie={movie} today={today} theater={theater} asOf={asOf} early={early} />
        </div>
        {early && <AllShowings early={early} chosen={s} today={today} onChoose={onChoose} />}
      </div>
    </dialog>
  )
}

function About({ movie, hidden, onHide }: Pick<Props, 'movie' | 'hidden' | 'onHide'>) {
  const [all, setAll] = useState(false)
  const { score, verdict, reviews, genre, director, trailer, synopsis } = movie.about ?? {}
  // Special screenings aren't listed under their full names.
  const name = encodeURIComponent(plainTitle(movie.title))
  const length = `${Math.floor(movie.runtime / 60)}h ${movie.runtime % 60}m`.replace(' 0m', '')
  return (
    <section className="about">
      <h2>{movie.title}</h2>
      <p className="facts">{[genre, length, movie.rating].filter(Boolean).map((fact) => <span key={fact}>{fact}</span>)}</p>
      <p className="links">
        <a href={reviews ?? `https://www.rottentomatoes.com/search?search=${name}`} target="_blank" rel="noreferrer" aria-label={`Rotten Tomatoes: ${score == null ? 'no score yet' : `${score}%, ${{ certified: 'Certified Fresh', fresh: 'Fresh', rotten: 'Rotten' }[verdict!]}`}`}>
          {verdict === 'certified' ? <img src={CERTIFIED_FRESH} alt="" /> : verdict === 'rotten' ? <Splat /> : <Tomato gray={score == null} />}
          {score == null ? <span className="none">No score yet</span> : <strong>{score}%</strong>}
        </a>
        <a href={trailer ?? `https://www.youtube.com/results?search_query=${name}%20trailer`} target="_blank" rel="noreferrer">
          <svg width="10" height="12" viewBox="0 0 10 12" aria-hidden="true"><path d="M0 0L10 6L0 12Z" fill="currentColor" /></svg>
          Trailer
        </a>
      </p>
      {synopsis && <button className={`synopsis ${all ? 'all' : ''}`} aria-expanded={all} onClick={() => setAll(!all)}>{synopsis}</button>}
      {director && <p className="director">Directed by <span>{director}</span></p>}
      <button className="hide" onClick={onHide}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
          <path d="M1.500 8C3 5 5.300 3.500 8 3.500S13 5 14.500 8C13 11 10.700 12.500 8 12.500S3 11 1.500 8Z" /><circle cx="8" cy="8" r="2" />
          {!hidden && <path d="M2.500 13.500L13.500 2.500" />}
        </svg>
        {hidden ? 'Show again' : 'Not interested'}
        {!hidden && <kbd title="Do this to a movie in the list to hide it without opening its card">{ALT} click</kbd>}
      </button>
    </section>
  )
}

function Tomato({ gray }: { gray: boolean }) {
  return (
    <svg className="verdict" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 6C5 3.500 1.500 8 1.500 13c0 5.500 4.500 9.500 10.500 9.500S22.500 18.500 22.500 13C22.500 8 19 3.500 12 6Z" fill={gray ? '#6b7080' : '#fa320a'} />
      <path d="M12 7.500C10 9.500 7.500 9.500 6 8.800 7.500 8 8 7 8.200 6 7 5.700 6 5.200 5.300 4.300c2-.5 4-.3 5.400.7L11.500 1.500l2 .5-.8 3c1.800-1 4-1 5.800 0-.9.8-1.900 1.200-3 1.300.3 1.200 1 2 2 2.700-2 .5-4 .2-5.500-1.500Z" fill={gray ? '#9298a6' : '#0ac855'} />
    </svg>
  )
}

function Splat() {
  return (
    <svg className="verdict" width="22" height="22" viewBox="-12 -12 24 24" aria-hidden="true">
      <g fill="#0ac855">
        <circle r="5.500" />
        {[8, 55, 98, 150, 200, 246, 300].map((angle, i) => (
          <path key={angle} transform={`rotate(${angle}) scale(${i % 2 ? 0.92 : 1.05})`} d="M-2.500 0C-1.500-4-1.800-6-2.600-8.500A2.700 2.700 0 1 1 2.600-8.500C1.800-6 1.500-4 2.500 0Z" />
        ))}
      </g>
    </svg>
  )
}

function ThisShowing({ s, note, movie, today, theater, asOf, early }: Omit<Props, 'hidden' | 'onChoose' | 'onHide' | 'onClose'>) {
  const day = dayLabel(s.date, today)
  const percent = percentTaken(s)
  const total = early?.places.reduce((sum, p) => sum + p.showings.length, 0) ?? 0
  return (
    <section className="showing">
      {early ? (
        <p className="note">
          {s === early.first ? 'First showing' : 'This showing'}
          {total > 1 && <button onClick={(e) => e.currentTarget.closest('dialog')!.querySelector('.all-showings')!.scrollIntoView({ block: 'nearest', behavior: isCalm() ? 'instant' : 'smooth' })}>See all {total} ↓</button>}
        </p>
      ) : note && <p className="note">{note}</p>}
      <header>
        <h3>{theater}<small>{day.name}, {day.date}</small></h3>
        {SCREENS[s.screen].logo ? <img src={SCREENS[s.screen].logo!} alt={SCREENS[s.screen].name} /> : <span>{SCREENS[s.screen].name}</span>}
      </header>
      {(s.is3D || s.openCaption || s.language) && (
        <p className="tags">
          {s.is3D && <img src={REAL_D_LOGO} alt="RealD 3D" />}
          {s.openCaption && <span>Open captions</span>}
          {s.language && <span>{s.language}</span>}
        </p>
      )}
      {/* The same bar as on the timeline, with its times written out. */}
      <dl className={s.trailers ? '' : 'on-time'}>
        {s.trailers && <div style={{ '--fill': `var(--${s.screen}-pale)` } as React.CSSProperties}><dt>Listed</dt><dd>{clock(s.listed)}</dd></div>}
        <div className="start" style={{ '--fill': `var(--${s.screen})` } as React.CSSProperties}><dt>{s.trailers ? 'Movie starts' : 'Starts on time'}</dt><dd>{clock(movieStart(s))}</dd></div>
        <div className="end"><dt>Ends</dt><dd>{clock(movieEnd(s, movie.runtime))}</dd></div>
      </dl>
      {!s.soldOut && s.seats && (
        <div className="seats">
          <span className="meter"><i style={{ width: `${percent}%` }} /></span>
          <strong>{percent}% full</strong> <span>as of {asOf}</span>
        </div>
      )}
      <a className="book" href={seatsUrl(s)} target="_blank" rel="noreferrer">{s.soldOut ? 'Sold out · check on AMC' : 'See seats and reserve'} ↗</a>
    </section>
  )
}

// Movies that are too far off for the table and timeline have nowhere else to show all their times, so this is a small table of
// its own: days across, a band for each theater. The dates and theater names stay in view as it scrolls.
function AllShowings({ early, chosen, today, onChoose }: { early: EarlySale; chosen: Showing; today: string; onChoose: (s: Showing) => void }) {
  const ref = useRef<HTMLElement>(null)
  // What you chose shows up beside this, or above it on a narrow screen, where it may have scrolled away.
  const choose = (s: Showing) => {
    onChoose(s)
    ref.current?.closest('dialog')!.querySelector('.showing')!.scrollIntoView({ block: 'nearest', behavior: isCalm() ? 'instant' : 'smooth' })
  }
  const days = [...new Set(early.places.flatMap((p) => p.dates))].sort()
  return (
    <section className="all-showings" ref={ref} aria-label="All showings">
      <table>
        <thead>
          <tr>
            {days.map((date) => {
              const { name, date: day, weekend } = dayLabel(date, today)
              return <th key={date} scope="col" className={weekend ? 'weekend' : ''}><strong>{name}</strong>{day}</th>
            })}
          </tr>
        </thead>
        {early.places.map(({ theater, showings, screens }) => (
          <tbody key={theater.id}>
            <tr><th colSpan={days.length} scope="rowgroup"><span>{theater.name}<Formats screens={screens} /></span></th></tr>
            <tr>
              {days.map((date) => (
                <td key={date} className={dayLabel(date, today).weekend ? 'weekend' : ''}>
                  {showings.filter((s) => s.date === date).map((s) => (
                    <Chip key={s.id} s={s} movie={early.movie} mode="listed" faded={false} chosen={s === chosen} onOpen={choose} />
                  ))}
                </td>
              ))}
            </tr>
          </tbody>
        ))}
      </table>
    </section>
  )
}
