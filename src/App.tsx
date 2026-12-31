import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { Detail } from './components/Detail.tsx'
import { Early } from './components/Early.tsx'
import { Emblem } from './components/Emblem.tsx'
import { TheaterPicker } from './components/TheaterPicker.tsx'
import { Timeline } from './components/Timeline.tsx'
import { WeekGrid, type TimeMode } from './components/WeekGrid.tsx'
import data from './data/showtimes.json'
import { SCREENS } from './images.ts'
import { SORTS } from './layout.ts'
import { fromQuery, LINK_DEFAULTS, toQuery, type Linked } from './link.ts'
import { addDays, clock, filmOf, fitsWindow, isPast, lastShown, movieEnd, onePerFilm, onSaleEarly, plainTitle, SCREEN_ORDER, theaterNow, whereAndWhen, type EarlySale, type Schedule, type Screen, type Showing } from './model.ts'
import { poof } from './poof.ts'
import { mergeOrder, moveMovie, type Order } from './order.ts'

const { theaters: wholeSchedule, movies: allMovies } = data as Schedule
// Everything but the "On sale early" list and links to its showings stops at the first big gap.
const until = lastShown(wholeSchedule)
const allTheaters = wholeSchedule.map((t) => ({ ...t, showings: t.showings.filter((s) => s.date <= until) }))
const early = onSaleEarly(wholeSchedule, allMovies)
const everyShowing = allTheaters.flatMap((t) => t.showings)
const count = (id: string) => everyShowing.filter((s) => s.movieId === id).length
const movieById = new Map(allMovies.map((m) => [m.id, m]))
const films = new Map(allMovies.map((m) => [m.id, filmOf(m.title)]))
const film = (id: string) => films.get(id)!
// Most showings first, until you drag them into your own order.
const playing = [...new Set(everyShowing.map((s) => s.movieId))].sort((a, b) => count(b) - count(a))
const at = allTheaters.map((t) => ({
  ...t,
  days: [...new Set(t.showings.map((s) => s.date))].sort(),
  playing: playing.filter((id) => t.showings.some((s) => s.movieId === id)),
  screens: SCREEN_ORDER.filter((screen) => t.showings.some((s) => s.screen === screen)),
  asOf: new Date(t.scrapedAt).toLocaleString('en-US', {
    timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  }),
}))

// One clock for every theater, so switching or comparing never moves the hours.
const hours: [number, number] = [
  Math.floor(Math.min(...everyShowing.map((s) => s.listed)) / 60) * 60,
  Math.ceil(Math.max(...everyShowing.map((s) => movieEnd(s, movieById.get(s.movieId)!.runtime))) / 60) * 60,
]

// The rooms worth narrowing down to.
const PREMIUM = ['dolby', 'film', 'imax'] as const

type Saved = Order & Linked & {
  knownTheaters: string[]
  hidden: string[] // films you're not interested in, including ones that have left
  earlySeen: string[] // films in "on sale early" that aren't news to you
}

const earlyFilms = early.map((e) => filmOf(e.movie.title))
const AT_FRONT = 3 // new ones at a time, since opera seasons go on sale all at once

const DEFAULTS: Saved = { ...LINK_DEFAULTS, theaters: [at[0].id], knownTheaters: at.map((t) => t.id), order: [], fresh: [], hidden: [], earlySeen: earlyFilms }

const readLink = () => {
  const showing = new URLSearchParams(location.search).get('showing')
  return {
    link: fromQuery(location.search, { theaters: DEFAULTS.knownTheaters, movies: playing, hours }),
    showing: wholeSchedule.flatMap((t) => t.showings).find((s) => s.id === showing),
  }
}

// Where you are, as opposed to how you've adjusted it. Back returns to the last place and leaves adjustments alone.
const placeOf = (s: Pick<Linked, 'theaters' | 'view'>, showing?: string) => [s.theaters.join(), s.view, showing].join('|')

function load(): { state: Saved; linked: boolean; showing?: Showing } {
  let saved = DEFAULTS
  try {
    const { dolbyOnly, theater, ...stored } = JSON.parse(localStorage.getItem('amc-viz') ?? '{}')
    saved = { ...DEFAULTS, ...(theater && { theaters: [theater] }), ...stored }
    // Saved back when Magic Johnson was the only theater.
    if (stored.order && !stored.knownTheaters) saved = { ...saved, knownTheaters: ['magic-johnson'], only: dolbyOnly ? ['dolby'] : [] }
  } catch {
    // Storage blocked or unreadable: start from the defaults.
  }
  const { link, showing } = readLink()
  const couldBeNew = (id: string) => at.some((t) => saved.knownTheaters.includes(t.id) && t.playing.includes(id))
  const selected = saved.theaters.filter((id) => at.some((t) => t.id === id))
  const inTwoWeeks = addDays(theaterNow(new Date()).date, 14)
  const isFarOff = (id: string) => everyShowing.every((s) => s.movieId !== id || s.date > inTwoWeeks)
  const merged = mergeOrder(playing, saved, couldBeNew, isFarOff)
  const state = {
    ...saved,
    ...merged,
    fresh: merged.fresh.filter((id) => !saved.hidden.includes(film(id))),
    knownTheaters: DEFAULTS.knownTheaters,
    theaters: selected.length > 0 ? selected : DEFAULTS.theaters,
    picks: saved.picks.filter((id) => movieById.has(id) && !saved.hidden.includes(film(id))),
    ...link,
  }
  return { state, linked: Boolean(link.theaters), showing }
}

const LEGEND: Record<Screen, string> = { dolby: 'Dolby Theater', film: 'IMAX 70mm', imax: 'IMAX Theater', prime: 'PRIME Theater', xl: 'XL Screen', laser: 'Laser Screen', digital: 'Digital Screen' }

const TIME_MODES: { id: TimeMode; label: string }[] = [
  { id: 'listed', label: 'Listed' },
  { id: 'starts', label: 'Movie starts' },
  { id: 'ends', label: 'Ends' },
]

export default function App() {
  const [first] = useState(load)
  const [state, setState] = useState(first.state)
  const [open, setOpen] = useState<{ s: Showing; note?: string } | null>(first.showing ? { s: first.showing } : null)
  // A link can pick a movie you've hidden. It's shown until you leave, and stays hidden after that.
  const [visiting, setVisiting] = useState(() => (first.linked ? first.state.picks.map(film) : []))
  const [listingEarly, setListingEarly] = useState(false)
  const [undo, setUndo] = useState<{ film: string; title: string; picks: string[] } | null>(null)
  const [now, setNow] = useState(() => theaterNow(new Date()))

  useEffect(() => {
    const timer = setInterval(() => setNow(theaterNow(new Date())), 30_000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!undo) return
    const timer = setTimeout(() => setUndo(null), 7000)
    return () => clearTimeout(timer)
  }, [undo])

  useEffect(() => {
    // Just looking at someone's link shouldn't replace your own saved picks. Changing something does.
    if (first.linked && state === first.state) return
    try {
      localStorage.setItem('amc-viz', JSON.stringify(state))
    } catch {
      // Not remembered, still works.
    }
  }, [first, state])

  // The address always leads back to what's on screen, so it can be copied and shared.
  const query = toQuery(state, open?.s.id)
  const place = placeOf(state, open?.s.id)
  const last = useRef({ query, place, card: Boolean(open) })
  useEffect(() => {
    const from = last.current
    last.current = { query, place, card: Boolean(open) }
    if (place !== from.place) {
      // Another showing on the same card isn't a step to go back through.
      if (open && from.card) {
        history.replaceState(history.state, '', query)
        return
      }
      history.replaceState(history.state, '', from.query) // in case it was still waiting below
      history.pushState({ card: Boolean(open) }, '', query)
      return
    }
    // After a pause, because Safari blocks rapid history updates, which dragging the slider would cause.
    const timer = setTimeout(() => history.replaceState(history.state, '', query), 200)
    return () => clearTimeout(timer)
  }, [query, place, open])

  useEffect(() => {
    const onBack = () => {
      const { link: { theaters, view }, showing } = readLink()
      if (!theaters || !view) return
      last.current.place = placeOf({ theaters, view }, showing?.id) // already in the history, so not a new step
      setState((s) => (placeOf(s) === placeOf({ theaters, view }) ? s : { ...s, theaters, view }))
      setOpen((o) => (o?.s === showing ? o : showing ? { s: showing } : null))
    }
    addEventListener('popstate', onBack)
    return () => removeEventListener('popstate', onBack)
  }, [])

  // Closing a card is the same as going back from it, unless the page was opened on it by a link.
  const closeCard = () => {
    if (history.state?.card) {
      last.current.place = placeOf(state)
      history.back()
    }
    setOpen(null)
  }

  const update = (change: Partial<Saved>) => setState({ ...state, ...change })
  const theaters = at.filter((t) => state.theaters.includes(t.id))
  const playingHere = playing.filter((id) => theaters.some((t) => t.playing.includes(id)))
  const screens = SCREEN_ORDER.filter((screen) => theaters.some((t) => t.screens.includes(screen)))
  const allDays = [...new Set(theaters.flatMap((t) => t.days))].sort()
  const upcoming = allDays.filter((d) => d >= now.date)
  const days = upcoming.length ? upcoming : allDays

  // Picks and filters carry over between theaters and screens, and are ignored where they don't apply:
  // a pick that isn't in Dolby shouldn't leave "Dolby only" blank.
  const only = state.only.filter((screen) => screens.includes(screen))
  const onScreen = new Set(
    theaters.flatMap((t) => t.showings.filter((s) => only.includes(s.screen) && days.includes(s.date)).map((s) => s.movieId)),
  )
  const isHidden = (id: string) => state.hidden.includes(film(id)) && !visiting.includes(film(id))
  const listed = state.order.filter((id) => playingHere.includes(id) && !isHidden(id) && (only.length === 0 || onScreen.has(id)))
  const picks = state.picks.filter((id) => listed.includes(id))
  // Picked movies visit the front. Your own order is untouched, so they go back when unpicked.
  const unpicked = listed.filter((id) => !picks.includes(id))
  // A new pick joins at the end of the picked ones, so the earlier picks don't move.
  const movies = [...picks, ...unpicked].map((id) => movieById.get(id)!)

  // Hidden movies you could still go and see. Ones that have left are remembered, but not offered.
  const canSee = new Set(theaters.flatMap((t) => t.showings.filter((s) => upcoming.length === 0 || !isPast(s, now)).map((s) => s.movieId)))
  const hidden = onePerFilm(state.order.filter((id) => canSee.has(id) && isHidden(id)).map((id) => movieById.get(id)!))

  // One movie leaves nothing to group by movie, so that option goes away and start time stands in.
  // The saved sort is untouched, so picking a second movie brings it back.
  const oneMovie = picks.length === 1
  const sort = oneMovie && state.sort === 'movie' ? 'start' : state.sort

  // Tapping or moving a movie means you've seen it, so it stops being new.
  const seen = (id: string) => state.fresh.filter((f) => f !== id)
  const move = (id: string, to: number) => update({ order: moveMovie(state.order, unpicked, id, to), fresh: seen(id) })
  const togglePick = (id: string) => update({ fresh: seen(id), picks: state.picks.includes(id) ? state.picks.filter((p) => p !== id) : [...state.picks, id] })

  // It goes up in smoke where it was let go, or else from its place in the list, if that's in view.
  const hide = (id: string, dragged?: HTMLElement) => {
    const inList = document.querySelector<HTMLElement>(`.movie[data-slide="${id}"], [data-slide="${id}"] .movie`)
    const box = inList?.getBoundingClientRect()
    const list = inList?.closest('[data-reorder]')?.getBoundingClientRect()
    if (dragged) poof(dragged)
    else if (inList && box && list && box.right > list.left && box.left < list.right && box.bottom > list.top && box.top < list.bottom) poof(inList)
    const name = film(id)
    const isFilm = (other: string) => film(other) === name
    update({ hidden: [...state.hidden, name], picks: state.picks.filter((p) => !isFilm(p)), fresh: state.fresh.filter((f) => !isFilm(f)) })
    setVisiting(visiting.filter((v) => v !== name))
    setUndo({ film: name, title: plainTitle(movieById.get(id)!.title), picks: state.picks.filter(isFilm) })
  }
  const unhide = (name: string, picks: string[] = []) => {
    update({ hidden: state.hidden.filter((h) => h !== name), picks: [...state.picks, ...picks] })
    setUndo(null)
  }

  // Just went on sale, soonest first. Tapping one, or looking through the list, means you've seen it.
  const earlyHere = early.filter((e) => !state.hidden.includes(filmOf(e.movie.title)))
  const earlyFresh = earlyHere.filter((e) => !state.earlySeen.includes(filmOf(e.movie.title)))
  const openEarly = (e: EarlySale) => {
    setOpen({ s: e.first })
    if (earlyFresh.includes(e)) update({ earlySeen: [...state.earlySeen, filmOf(e.movie.title)] })
  }
  const inFront = picks.length > 0 ? [] : earlyFresh.filter((e) => only.length === 0 || e.places.some((p) => p.screens.some((s) => only.includes(s)))).slice(0, AT_FRONT)
  const earlyInList = { list: earlyHere, fresh: inFront, today: now.date, onOpen: openEarly, onList: () => setListingEarly(true) }

  const asOf = theaters.toSorted((a, b) => a.scrapedAt.localeCompare(b.scrapedAt))[0].asOf // the oldest, to be safe
  const openIn = open && wholeSchedule.find((t) => t.showings.includes(open.s))
  const openAt = openIn && at.find((t) => t.id === openIn.id)

  // Command-click, Control-click or right-click on a movie opens its card without picking it.
  // The card needs a showing, so it gets the next one you could go to.
  const peek = (id: string) => {
    const { runtime } = movieById.get(id)!
    const all = theaters
      .flatMap((t) => t.showings.filter((s) => s.movieId === id && (only.length === 0 || only.includes(s.screen))))
      .sort((a, b) => a.date.localeCompare(b.date) || a.listed - b.listed)
    const next = all.filter((s) => !isPast(s, now))
    const inHours = state.view === 'timeline' ? next.find((s) => fitsWindow(s, runtime, state.timeWindow)) : undefined
    const s = inHours ?? next[0] ?? all.at(-1)
    if (!s) return
    const [from, to] = state.timeWindow.map((m) => clock(m).replace(':00', ''))
    setOpen({ s, note: inHours ? `Next showing between ${from} and ${to}` : next[0] ? 'Next showing' : 'Last showing' })
    if (state.fresh.includes(id)) update({ fresh: seen(id) })
  }
  const clicksThat = (act: (id: string) => void, altAct = act) => (id: string) => ({
    onClick: (e: MouseEvent) => (e.metaKey || e.ctrlKey ? peek(id) : e.altKey ? altAct(id) : act(id)),
    onContextMenu: (e: MouseEvent) => {
      if ((e.nativeEvent as PointerEvent).pointerType === 'touch') return // a long press is for dragging
      e.preventDefault()
      peek(id)
    },
  })
  const movieClicks = clicksThat(togglePick, (id) => hide(id)) // Option-click is the quick way to say "not interested"
  const hiddenClicks = clicksThat((id) => unhide(film(id)))
  const about = (id: string) => whereAndWhen(wholeSchedule.filter((t) => state.theaters.includes(t.id)), (other) => film(other) === film(id), now)
  const shared = { about, days, movies, hidden, early: earlyInList, hiddenClicks, theaters, now, picks, fresh: state.fresh, onMove: move, onHide: hide, only, movieClicks, onOpen: (s: Showing) => setOpen({ s }) }

  const toggleHidden = () => {
    if (!open) return
    const id = open.s.movieId
    if (state.hidden.includes(film(id))) unhide(film(id))
    else hide(id)
    closeCard()
  }

  return (
    <div className="app">
      <header>
        <TheaterPicker theaters={at} selected={state.theaters} onChange={(theaters) => update({ theaters })} />
        <div className="segmented" role="group" aria-label="View">
          <button aria-pressed={state.view === 'grid'} onClick={() => update({ view: 'grid' })}>Table</button>
          <button aria-pressed={state.view === 'timeline'} onClick={() => update({ view: 'timeline' })}>Timeline</button>
        </div>
        {state.view === 'grid' && (
          <div className="segmented" role="group" aria-label="Which time to show">
            {TIME_MODES.map((m) => (
              <button key={m.id} aria-pressed={state.timeMode === m.id} onClick={() => update({ timeMode: m.id })}>{m.label}</button>
            ))}
          </div>
        )}
        {/* These are one room each, so on their own there is nothing to sort. */}
        {state.view === 'timeline' && only.length === 0 && (
          <div className="segmented" role="group" aria-labelledby="sort-label">
            <span id="sort-label">Sort by</span>
            {SORTS.filter((o) => !oneMovie || o.id !== 'movie').map((o) => (
              <button key={o.id} aria-pressed={sort === o.id} onClick={() => update({ sort: o.id })}>{o.label}</button>
            ))}
          </div>
        )}
        {PREMIUM.filter((screen) => screens.includes(screen)).map((screen) => (
          <button
            key={screen}
            className="toggle"
            aria-pressed={only.includes(screen)}
            onClick={() => update({ only: only.includes(screen) ? state.only.filter((o) => o !== screen) : [...state.only, screen] })}
          >
            {screen === 'imax' ? <Emblem screen="imax" room={64} natural /> : <img className={screen} src={SCREENS[screen].logo!} alt={SCREENS[screen].name} />} only
          </button>
        ))}
        {picks.length > 0 && <button className="clear" onClick={() => update({ picks: [] })}>Clear picks</button>}
      </header>

      {state.view === 'grid' ? <WeekGrid key={state.theaters.join()} {...shared} timeMode={state.timeMode} part={state.part} onPart={(part) => update({ part })} /> : <Timeline key={state.theaters.join()} {...shared} hours={hours} sort={sort} timeWindow={state.timeWindow} onWindow={(timeWindow) => update({ timeWindow })} />}

      <footer>
        {state.view === 'timeline' && <span className="key-bar"><i>Trailers</i><b>Movie</b></span>}
        <span>Schedule from {asOf}</span>
        <div className="legend">
          {state.view === 'grid' && (
            <>
              <span><sup>3D</sup> RealD 3D</span>
              <span><sup>CC</sup> Open captions</span>
              <span><b className="chip sample seats">7:00<i><b style={{ width: '60%' }} /></i></b> Seats taken</span>
            </>
          )}
          {screens.map((screen) => (
            <span key={screen}>
              {/* The table has no logos, so there it's a time, colored as it would be. */}
              {state.view === 'grid'
                ? <b className={`chip sample ${screen}`}>7:00</b>
                : <b className={`swatch ${screen}`}><Emblem screen={screen} {...(screen === 'imax' || screen === 'prime' ? { room: 50, natural: true } : { room: 26 })} /></b>} {LEGEND[screen]}
            </span>
          ))}
        </div>
      </footer>

      <div role="status">
        {undo && <p className="undo"><span>{undo.title} hidden</span> <button onClick={() => unhide(undo.film, undo.picks)}>Undo</button></p>}
      </div>

      {listingEarly && <Early list={early} today={now.date} hidden={state.hidden} fresh={earlyFresh} onOpen={openEarly} onUnhide={(name) => unhide(name)} onClose={() => { setListingEarly(false); update({ earlySeen: earlyFilms }) }} />}

      {open && openAt && <Detail key={film(open.s.movieId)} early={early.find((e) => filmOf(e.movie.title) === film(open.s.movieId))} onChoose={(s) => setOpen({ s })} s={open.s} note={open.note} movie={movieById.get(open.s.movieId)!} today={now.date} theater={openAt.name} asOf={openAt.asOf} hidden={state.hidden.includes(film(open.s.movieId))} onHide={toggleHidden} onClose={closeCard} />}
    </div>
  )
}
