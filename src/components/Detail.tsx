import { useEffect, useRef } from 'react'
import { IMAX_70MM_LOGO, REAL_D_LOGO, SCREENS } from '../images.ts'
import { clock, dayLabel, movieEnd, movieStart, percentTaken, seatsUrl, TRAILER_MINUTES, type Movie, type Showing } from '../model.ts'
import { Still } from './Still.tsx'

export function Detail({ s, movie, today, theater, asOf, onClose }: { s: Showing; movie: Movie; today: string; theater: string; asOf: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    // No close() on cleanup: it would fire onClose, and unmounting removes the dialog anyway.
    if (!ref.current?.open) ref.current?.showModal()
  }, [])

  const day = dayLabel(s.date, today)
  const percent = percentTaken(s)
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => e.target === e.currentTarget && onClose()} aria-label={movie.title}>
      <div className="detail">
        <Still movie={movie} width={360} height={170} />
        <button className="close" onClick={onClose} aria-label="Close">×</button>
        <h2>{movie.title}</h2>
        <p className="sub">{theater} · {day.name}, {day.date} · {movie.rating}</p>
        <dl>
          <div><dt>Listed</dt><dd>{clock(s.listed)}</dd></div>
          <div className="key"><dt>Movie starts</dt><dd>{clock(movieStart(s))}</dd></div>
          <div><dt>Ends</dt><dd>{clock(movieEnd(s, movie.runtime))}</dd></div>
        </dl>
        <p className="sub">{s.trailers ? `Allows ${TRAILER_MINUTES} minutes of trailers.` : 'AMC lists no trailers for this one, so it starts on time.'}</p>
        <p className="logos">
          <img src={s.is70mm ? IMAX_70MM_LOGO : SCREENS[s.screen].logo} alt={s.is70mm ? 'IMAX 70mm' : SCREENS[s.screen].name} />
          {s.is3D && <img className="reald" src={REAL_D_LOGO} alt="RealD 3D" />}
          {s.openCaption && <span className="tag">Open captions</span>}
          {s.language && <span className="tag">{s.language}</span>}
        </p>
        {s.soldOut ? (
          <p className="seats"><strong>Sold out</strong> as of {asOf}</p>
        ) : s.seats ? (
          <div className="seats">
            <span className="meter"><i style={{ width: `${percent}%` }} /></span>
            {percent}% of seats taken ({s.seats.taken} of {s.seats.total}), as of {asOf}
          </div>
        ) : (
          <p className="sub">Seat count not collected for this showing.</p>
        )}
        <a className="book" href={seatsUrl(s)} target="_blank" rel="noreferrer">{s.soldOut ? 'Check on AMC' : 'See seats and reserve'} ↗</a>
      </div>
    </dialog>
  )
}
