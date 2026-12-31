import { useEffect, useRef } from 'react'
import { SCREENS } from '../images.ts'
import { addDays, dayLabel, filmOf, type EarlySale, type Screen } from '../model.ts'
import { Still } from './Still.tsx'

export type EarlyInList = {
  list: EarlySale[] // without the ones you're not interested in
  fresh: EarlySale[] // just went on sale, until you tap them
  today: string
  onOpen: (e: EarlySale) => void
  onList: () => void
}

// One that just went on sale, at the front of the movies. There's nothing to pick or drag yet, so tapping it opens its card.
export function NewEarly({ sale, today, width, height, inTable, onOpen }: { sale: EarlySale; today: string; width: number; height: number; inTable?: boolean; onOpen: (e: EarlySale) => void }) {
  return (
    <button className="movie" aria-haspopup="dialog" onClick={() => onOpen(sale)}>
      <Still movie={sale.movie} width={width} height={height} starts={dayLabel(sale.first.date, today).date} />
      <span><strong>{sale.movie.title}</strong>{inTable && <em className="new">New</em>}</span>
      {!inTable && <em className="new">New</em>}
    </button>
  )
}

// The end of the movies: the rest, as a small pile of pictures that opens the whole list.
export function EarlyTile({ list, onList }: Pick<EarlyInList, 'list' | 'onList'>) {
  if (list.length === 0) return null
  return (
    <button className="movie early-tile" aria-haspopup="dialog" onClick={onList}>
      <span className="pile">{list.slice(0, 3).map((e) => <Still key={e.movie.id} movie={e.movie} width={30} height={34} />)}</span>
      <span><strong>{list.length} on sale early</strong></span>
    </button>
  )
}

// The same two, as rows of the table.
export function EarlyRows({ part, list, fresh, today, columns, width, stillWidth, onOpen, onList }: EarlyInList & { part: 'new' | 'rest'; columns: number; width: number; stillWidth: number }) {
  // Beside the movie, and as wide as what's in view.
  const beside = { left: stillWidth < 80 ? 182 : 122, maxWidth: width - (stillWidth < 80 ? 182 : 122) - 12 }
  if (part === 'new') return fresh.map((e) => {
    const { name, date } = dayLabel(e.first.date, today)
    return (
      <tr key={e.movie.id}>
        <th scope="row"><NewEarly sale={e} today={today} width={stillWidth} height={44} inTable onOpen={onOpen} /></th>
        <td colSpan={columns} className="early-cell"><button style={beside} onClick={() => onOpen(e)}>Tickets on sale. Starts {name} {date} at {e.places.map((p) => p.theater.name).join(' and ')} ›</button></td>
      </tr>
    )
  })
  return list.length > 0 && (
    <tr>
      <th scope="row"><EarlyTile list={list} onList={onList} /></th>
      <td colSpan={columns} className="early-cell"><button style={beside} tabIndex={-1} onClick={onList}>{list.map((e) => e.movie.title).join(', ')}</button></td>
    </tr>
  )
}

type Props = { list: EarlySale[]; today: string; hidden: string[]; fresh: EarlySale[]; onOpen: (e: EarlySale) => void; onUnhide: (film: string) => void; onClose: () => void }

// "Jan 28", "Jan 21, Jan 24" or "Jan 28 – Feb 3"
function when(dates: string[], today: string) {
  const day = (date: string) => dayLabel(date, today).date
  const apart = dates.length === 2 && addDays(dates[0], 1) !== dates[1]
  return dates.length === 1 ? day(dates[0]) : `${day(dates[0])}${apart ? ', ' : ' – '}${day(dates.at(-1)!)}`
}

export function Formats({ screens }: { screens: Screen[] }) {
  return screens.filter((s) => s === 'dolby' || s === 'film' || s === 'imax').map((s) => <span key={s} className={`format ${s}`}>{s === 'dolby' ? 'Dolby' : SCREENS[s].name}</span>)
}

// Movies you can already get tickets for that are too far off for the table and timeline, at every theater, not just the ones on screen.
export function Early({ list, today, hidden, fresh, onOpen, onUnhide, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal()
  }, [])
  const isHidden = (e: EarlySale) => hidden.includes(filmOf(e.movie.title))

  return (
    <dialog ref={ref} className="early" onClose={(e) => e.target === e.currentTarget && onClose()} onClick={(e) => e.target === e.currentTarget && onClose()} aria-labelledby="early-title">
      <div>
        <header>
          <h2 id="early-title">On sale early</h2>
          <p>Tickets are out, but these are too far off for the table and timeline.</p>
          <button className="close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <ul>
          {[...list].sort((a, b) => Number(isHidden(a)) - Number(isHidden(b))).map((e) => (
            <li key={e.movie.id}>
              <button className={`movie ${isHidden(e) ? 'is-hidden' : ''}`} onClick={() => (isHidden(e) ? onUnhide(filmOf(e.movie.title)) : onOpen(e))}>
                <Still movie={e.movie} width={72} height={72} />
                <span>
                  <strong>{e.movie.title}{fresh.includes(e) && <em className="new">New</em>}</strong>
                  {isHidden(e) ? <small>Show again</small> : e.places.map(({ theater, dates, screens }) => (
                    <span key={theater.id} className="place">
                      <b>{when(dates, today)}</b> · {theater.name}
                      <Formats screens={screens} />
                    </span>
                  ))}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </dialog>
  )
}
