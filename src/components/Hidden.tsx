import { useEffect, useRef, useState } from 'react'
import type { Movie, MovieClicks, WhereAndWhen } from '../model.ts'
import { isCalm } from '../poof.ts'
import { Still } from './Still.tsx'

type Props = { movies: Movie[]; clicks: MovieClicks }

// Opening adds movies past the end of the list, so it also scrolls to where they are.
function useExpand() {
  const [expanded, setExpanded] = useState(false)
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (expanded) ref.current?.scrollIntoView({ block: 'start', inline: 'start', behavior: isCalm() ? 'instant' : 'smooth' })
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
          <Still movie={m} width={56} height={34} />
          <span><strong>{m.title}</strong><small>Show again</small></span>
        </button>
      ))}
    </>
  )
}

// The same, at the end of the table. They fill the width of the screen, and stay there when the days scroll sideways.
export function HiddenRows({ movies, clicks, columns, width, about }: Props & { columns: number; width: number; about: (movieId: string) => WhereAndWhen }) {
  const { expanded, toggle } = useExpand()
  return (
    <>
      <tr>
        <th scope="row"><button className="hidden-toggle" {...toggle}>{movies.length} hidden</button></th>
        <td colSpan={columns} />
      </tr>
      {expanded && (
        <tr className="hidden-movies">
          <td colSpan={columns + 1}>
            <div style={{ width }}>
              {movies.map((m) => {
                const { text, starts, leaving } = about(m.id)
                return (
                  <button key={m.id} className="movie is-hidden" {...clicks(m.id)}>
                    <Still movie={m} width={64} height={44} starts={starts} leaving={leaving} />
                    <span><strong>{m.title}</strong>{text && <small>{text}</small>}<small className="again">Show again</small></span>
                  </button>
                )
              })}
            </div>
          </td>
        </tr>
      )}
    </>
  )
}
