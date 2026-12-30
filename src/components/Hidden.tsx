import { useEffect, useRef, useState } from 'react'
import type { Movie, MovieClicks } from '../model.ts'
import { Still } from './Still.tsx'

type Props = { movies: Movie[]; clicks: MovieClicks }

// Opening adds movies past the end of the list, so it also scrolls to where they are.
function useExpand() {
  const [expanded, setExpanded] = useState(false)
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (expanded) ref.current?.scrollIntoView({ block: 'start', inline: 'start', behavior: calm ? 'instant' : 'smooth' })
  }, [expanded])
  return { expanded, toggle: { ref, 'aria-expanded': expanded, onClick: () => setExpanded(!expanded) } }
}

// The end of the timeline's strip of movies: the ones you're not interested in. Tapping one brings it back.
export function HiddenInRail({ movies, clicks }: Props) {
  const { expanded, toggle } = useExpand()
  return (
    <>
      <button className="hidden-toggle" {...toggle}>{movies.length} hidden</button>
      {expanded && movies.map((m) => (
        <button key={m.id} className="movie is-hidden" {...clicks(m.id)}>
          <Still movie={m} width={48} height={34} />
          <span><strong>{m.title}</strong><small>Show again</small></span>
        </button>
      ))}
    </>
  )
}

// The same, as the last rows of the week grid.
export function HiddenRows({ movies, clicks, columns, stillWidth }: Props & { columns: number; stillWidth: number }) {
  const { expanded, toggle } = useExpand()
  return (
    <>
      <tr>
        <th scope="row"><button className="hidden-toggle" {...toggle}>{movies.length} hidden</button></th>
        <td colSpan={columns} />
      </tr>
      {expanded && movies.map((m) => (
        <tr key={m.id}>
          <th scope="row">
            <button className="movie is-hidden" {...clicks(m.id)}>
              <Still movie={m} width={stillWidth} height={44} />
              <span><strong>{m.title}</strong><small>Show again</small></span>
            </button>
          </th>
          <td colSpan={columns} />
        </tr>
      ))}
    </>
  )
}
