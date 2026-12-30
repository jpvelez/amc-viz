import { useLayoutEffect, useRef, type RefObject } from 'react'
import { isCalm } from '../poof.ts'

const TIMING = { duration: 280, easing: 'cubic-bezier(0.2, 0, 0, 1)' }
const MOVING = 'thead th:not(.corner), thead .date, .parts button, tbody tr:not(.hidden-movies) > *, .cell, .cell > *, .band-labels span, tbody .movie'

type Press = { day: number; x: number; top: number; anchors: { el: HTMLElement; top: number }[]; boxes: Map<HTMLElement, DOMRect> }

// Cuts every day down to one part, or brings the rest back, smoothly. The day you pressed ends up under the pointer, as far
// as the list can scroll, and the theater or movie at the top stays there while the rows change height.
// Everything is laid out once, then slides from where it was: laying out weeks of showings every frame is too slow.
// Call the function this returns before changing the part.
export function useFold(scroller: RefObject<HTMLElement | null>, part: string | null, dayWidth: number, days: number, sideWidth: number) {
  const pressed = useRef<Press | null>(null)
  const running = useRef<Animation[]>([])

  useLayoutEffect(() => {
    const list = scroller.current
    const press = pressed.current
    pressed.current = null
    if (!list || !press) return
    for (const a of running.current) if (a.playState === 'running') a.cancel() // slow, so only if it's needed
    running.current = []

    list.toggleAttribute('data-folding', true)
    // Whole days, so it settles where scrolling would snap to.
    const fit = Math.round((list.clientWidth - sideWidth) / dayWidth)
    const first = Math.min(press.day - Math.floor((press.x - sideWidth) / dayWidth), days - fit)
    list.scrollTo({ left: Math.max(0, first) * dayWidth, top: press.top, behavior: 'instant' })
    const anchor = press.top > 0 && press.anchors.find((a) => a.el.isConnected)
    if (anchor) {
      const box = anchor.el.getBoundingClientRect()
      // If it got much shorter, its last times stay in view.
      const end = list.querySelector('thead')!.getBoundingClientRect().bottom + 60
      list.scrollBy({ top: Math.min(box.top - anchor.top, box.bottom - end), behavior: 'instant' })
    }
    if (isCalm()) {
      list.removeAttribute('data-folding')
      return
    }

    const view = list.getBoundingClientRect()
    const inView = (r: DOMRect) => r.right > view.left && r.left < view.right && r.bottom > view.top && r.top < view.bottom
    // Measure everything before moving anything.
    const moves = [...press.boxes].filter(([el]) => el.isConnected).map(([el, from]) => ({ el, from, to: el.getBoundingClientRect() })).filter((m) => inView(m.from) || inView(m.to))
    const added = [...list.querySelectorAll<HTMLElement>(MOVING)].filter((el) => !press.boxes.has(el) && inView(el.getBoundingClientRect()))
    const cells = new Map(moves.map((m) => [m.el, m]))
    running.current = moves.flatMap(({ el, from, to }) => {
      const cell = el.parentElement!.closest<HTMLElement>('.cell, td, th')
      if (!cell) {
        const [x, y] = [from.left - to.left, from.top - to.top]
        return x || y ? el.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], TIMING) : []
      }
      // What it's in is moving too, so this is only the rest of the way.
      const outer = cells.get(cell)
      if (!outer) return []
      const x = from.left - to.left - (outer.from.left - outer.to.left)
      const y = from.top - to.top - (outer.from.top - outer.to.top)
      return x || y ? el.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], TIMING) : []
    })
    for (const el of added) running.current.push(el.animate({ opacity: [0, 1] }, { ...TIMING, easing: 'ease-in' }))
    // Snapping stays off until then, or it would follow the headers as they slide.
    const mine = running.current
    Promise.allSettled(mine.map((a) => a.finished)).then(() => { if (running.current === mine) list.removeAttribute('data-folding') })
  }, [scroller, part, dayWidth, days, sideWidth])

  return (day: number, button: HTMLElement) => {
    const list = scroller.current!
    const box = button.getBoundingClientRect()
    const under = list.querySelector('thead')!.getBoundingClientRect().bottom
    const atTop = (selector: string) => [...list.querySelectorAll<HTMLElement>(selector)].find((el) => el.getBoundingClientRect().bottom > under)
    const row = atTop('tbody tr')
    const band = atTop('.band-labels > div')
    pressed.current = {
      day,
      x: box.left + box.width / 2 - list.getBoundingClientRect().left,
      top: list.scrollTop,
      anchors: [band && row?.contains(band) ? band : undefined, row].filter((el) => el !== undefined).map((el) => ({ el, top: el.getBoundingClientRect().top })),
      boxes: new Map([...list.querySelectorAll<HTMLElement>(MOVING)].map((el) => [el, el.getBoundingClientRect()])),
    }
  }
}
