import { fitsWindow, movieEnd, SCREEN_ORDER, type Movie, type Showing, type TimeWindow } from './model.ts'

export type Sort = 'movie' | 'start' | 'theater'
export const SORTS: { id: Sort; label: string }[] = [
  { id: 'movie', label: 'Movie' },
  { id: 'start', label: 'Start time' },
  { id: 'theater', label: 'Screen' },
]

// `group` counts the movies or screen types above, so the view can leave a small gap between them.
export type Placed = { item: Showing; lane: number; group: number }

// Rows of non-overlapping showings. Each showing takes the first row with room for it.
export function fillLanes(items: Showing[], end: (s: Showing) => number, lanes: Showing[][] = []) {
  for (const s of items) {
    const free = lanes.find((lane) => lane.every((o) => end(o) <= s.listed || o.listed >= end(s)))
    if (free) free.push(s)
    else lanes.push([s])
  }
  return lanes
}

// Each showing goes one row below the last, returning to the top once the top row is free,
// so start times read as diagonals from top left to bottom right.
function staircase(items: Showing[], end: (s: Showing) => number) {
  const lanes: Showing[][] = []
  let row = -1
  for (const s of items) {
    const free = (i: number) => !lanes[i] || end(lanes[i].at(-1)!) <= s.listed
    row = free(0) ? 0 : row + 1
    while (!free(row)) row++
    ;(lanes[row] ??= []).push(s)
  }
  return lanes
}

// The most showings on at once, which is the same however the rows are sorted.
export function busiest(showings: Showing[], end: (s: Showing) => number) {
  return Math.max(0, ...showings.map((s) => showings.filter((o) => o.listed <= s.listed && end(o) > s.listed).length))
}

export function layoutDay(showings: Showing[], movies: Movie[], sort: Sort, timeWindow: TimeWindow) {
  const runtime = new Map(movies.map((m) => [m.id, m.runtime]))
  const end = (s: Showing) => movieEnd(s, runtime.get(s.movieId)!)
  const byStart = [...showings].sort((a, b) => a.listed - b.listed || end(a) - end(b))

  let groups: Showing[][][]
  if (sort === 'movie') {
    // Same movie order every day. The best screens are placed first, so they get a movie's top rows.
    const byScreen = SCREEN_ORDER.flatMap((screen) => byStart.filter((s) => s.screen === screen))
    groups = movies.map((m) => fillLanes(byScreen.filter((s) => s.movieId === m.id), end))
  } else if (sort === 'theater') {
    groups = SCREEN_ORDER.map((screen) => fillLanes(byStart.filter((s) => s.screen === screen), end))
  } else {
    // The showings you can make set the order; the rest fill in around them.
    const fits = (s: Showing) => fitsWindow(s, runtime.get(s.movieId)!, timeWindow)
    groups = [fillLanes(byStart.filter((s) => !fits(s)), end, staircase(byStart.filter(fits), end))]
  }

  const placed: Placed[] = []
  let lane = 0
  const used = groups.filter((g) => g.length > 0)
  used.forEach((lanes, group) => {
    for (const items of lanes) {
      placed.push(...items.sort((a, b) => a.listed - b.listed).map((item) => ({ item, lane, group })))
      lane++
    }
  })
  return { placed, lanes: lane, groups: used.length }
}
