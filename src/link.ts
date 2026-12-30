import type { TimeMode } from './components/WeekGrid.tsx'
import { SORTS, type Sort } from './layout.ts'
import { PART_IDS, type Part } from './parts.ts'
import { DEFAULT_WINDOW, SCREEN_ORDER, type Screen, type TimeWindow } from './model.ts'

export type View = 'grid' | 'timeline'
// The part of the state that a link carries. Your movie order and "New" tags stay on your device.
export type Linked = { theaters: string[]; view: View; picks: string[]; only: Screen[]; timeMode: TimeMode; part: Part | null; timeWindow: TimeWindow; sort: Sort }

export const LINK_DEFAULTS: Omit<Linked, 'theaters'> = { view: 'timeline', picks: [], only: [], timeMode: 'listed', part: null, timeWindow: DEFAULT_WINDOW, sort: 'movie' }

const VIEWS: View[] = ['grid', 'timeline']
const TIMES: TimeMode[] = ['listed', 'starts', 'ends']

// Theaters and view are always written; the rest only when it isn't the default, to keep links short.
export function toQuery(s: Linked, showing?: string) {
  const [from, to] = s.timeWindow
  const parts = [
    `theaters=${s.theaters.join()}`,
    `view=${s.view}`,
    s.picks.length > 0 && `movies=${s.picks.join()}`,
    s.only.length > 0 && `only=${s.only.join()}`,
    s.timeMode !== LINK_DEFAULTS.timeMode && `times=${s.timeMode}`,
    s.part && `part=${s.part}`,
    (from !== DEFAULT_WINDOW[0] || to !== DEFAULT_WINDOW[1]) && `hours=${from / 60}-${to / 60}`,
    s.sort !== LINK_DEFAULTS.sort && `sort=${s.sort}`,
    showing && `showing=${showing}`,
  ]
  return `?${parts.filter(Boolean).join('&')}`
}

type Known = { theaters: string[]; movies: string[]; hours: TimeWindow }

// A link that names theaters describes the whole page, so what it leaves out is the default, not what this
// device had saved. An older link with only `?view=` changes just the view. Anything unknown is ignored.
export function fromQuery(query: string, known: Known): Partial<Linked> {
  const params = new URLSearchParams(query)
  const list = <T extends string>(name: string, allowed: readonly T[]) =>
    [...new Set(params.get(name)?.split(','))].filter((v): v is T => (allowed as readonly string[]).includes(v))
  const [view] = list('view', VIEWS)
  const theaters = list('theaters', known.theaters)
  if (theaters.length === 0) return view ? { view } : {}

  const [, from, to] = (params.get('hours')?.match(/^(\d+(?:\.5)?)-(\d+(?:\.5)?)$/) ?? []).map((n) => Number(n) * 60)
  const hoursOk = from >= known.hours[0] && to <= known.hours[1] && to - from >= 60
  return {
    theaters,
    view: view ?? LINK_DEFAULTS.view,
    picks: list('movies', known.movies),
    only: list('only', SCREEN_ORDER),
    timeMode: list('times', TIMES)[0] ?? LINK_DEFAULTS.timeMode,
    part: list('part', PART_IDS)[0] ?? LINK_DEFAULTS.part,
    timeWindow: hoursOk ? [from, to] : LINK_DEFAULTS.timeWindow,
    sort: list('sort', SORTS.map((s) => s.id))[0] ?? LINK_DEFAULTS.sort,
  }
}
