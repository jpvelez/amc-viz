import { still } from '../images.ts'
import type { Movie } from '../model.ts'

export function Still({ movie, width, height, starts, leaving }: { movie: Movie; width: number; height: number; starts?: string; leaving?: string }) {
  const src = still(movie, width * 2, height * 2)
  return (
    <span className="still" style={{ width, height }}>
      {src ? <img src={src} alt="" width={width} height={height} draggable={false} /> : <span>{movie.title[0]}</span>}
      {starts && <time><span className="visually-hidden">starts </span>{starts}</time>}
      {leaving && !starts && <span className="leaving">{leaving}</span>}
    </span>
  )
}
