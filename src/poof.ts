export const isCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

const PUFFS = 18

// A copy of a movie swells and dissolves into a few puffs of smoke. It sits on top of the page and cleans up after itself.
export function poof(movie: HTMLElement) {
  const box = movie.getBoundingClientRect()
  const layer = document.createElement('div')
  layer.className = 'poof'
  layer.setAttribute('aria-hidden', 'true')
  Object.assign(layer.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` })
  const copy = movie.cloneNode(true) as HTMLElement
  copy.className = 'drag-ghost'
  Object.assign(copy.style, { position: 'absolute', width: '100%', transform: '' })
  layer.append(copy)
  document.body.append(layer)

  if (isCalm()) {
    copy.animate({ opacity: [1, 0] }, { duration: 250, fill: 'forwards' }).finished.finally(() => layer.remove())
    return
  }
  const playing = [
    copy.animate(
      [
        { transform: 'none', opacity: 1, filter: 'none' },
        { transform: 'scale(1.08)', opacity: 0.9, filter: 'blur(1px)', offset: 0.3 },
        { transform: 'scale(0.7)', opacity: 0, filter: 'blur(8px)' },
      ],
      { duration: 340, easing: 'ease-out', fill: 'forwards' },
    ),
  ]
  for (let i = 0; i < PUFFS; i++) {
    // All over the movie, drifting outward: evenly spread in angle, unevenly in everything else.
    const angle = ((i + Math.random()) / PUFFS) * 2 * Math.PI
    const reach = 0.12 + Math.random() * 0.34
    const size = box.height * (0.6 + Math.random() * 0.7)
    const x = box.width * (0.5 + reach * Math.cos(angle)) - size / 2
    const y = box.height * (0.5 + reach * Math.sin(angle)) - size / 2
    const drift = 18 + Math.random() * 16
    const puff = document.createElement('i')
    Object.assign(puff.style, { left: `${x}px`, top: `${y}px`, width: `${size}px`, height: `${size}px` })
    layer.append(puff)
    playing.push(
      puff.animate(
        [
          { transform: 'scale(0.3)', opacity: 0 },
          { transform: `translate(${drift * 0.5 * Math.cos(angle)}px, ${drift * 0.5 * Math.sin(angle)}px) scale(1)`, opacity: 0.6, offset: 0.35 },
          { transform: `translate(${drift * Math.cos(angle)}px, ${drift * Math.sin(angle)}px) scale(1.5)`, opacity: 0 },
        ],
        { duration: 480 + Math.random() * 140, delay: 60, easing: 'ease-out', fill: 'both' },
      ),
    )
  }
  Promise.allSettled(playing.map((a) => a.finished)).then(() => layer.remove())
}
