import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { isCalm } from '../poof.ts'

// When the picks or the hidden movies change, movies slide to their new places instead of jumping. A new pick also scrolls the list
// back toward the start, just far enough to show it with as many of the earlier picks as fit. Reordering by hand is left alone: the drag has already moved things.
export function useSlide(list: RefObject<HTMLElement | null>, axis: 'x' | 'y', picks: string[], hidden: string) {
  const last = useRef({ places: new Map<string, number>(), picks, hidden })
  const scrollKey = axis === 'x' ? 'scrollLeft' : 'scrollTop'
  // Where it was scrolled to before a change. Picking can make the table so much shorter that the browser has already moved it by the time we look.
  const scrolled = useRef(0)
  useEffect(() => {
    const el = list.current
    if (!el) return
    const onScroll = () => { scrolled.current = el[scrollKey] }
    onScroll()
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [list, scrollKey])
  useLayoutEffect(() => {
    const items = [...(list.current?.querySelectorAll<HTMLElement>('[data-slide]') ?? [])]
    const places = new Map(items.map((el) => [el.dataset.slide!, axis === 'x' ? el.offsetLeft : el.offsetTop]))
    const before = last.current
    last.current = { places, picks, hidden }
    // Dragging a movie out has already closed the gap.
    const settled = list.current?.hasAttribute('data-settled')
    list.current?.removeAttribute('data-settled')
    if (before.picks.join() === picks.join() && before.hidden === hidden) return

    const calm = isCalm()
    if (picks.length > before.picks.length) {
      const el = items.find((item) => item.dataset.slide === picks.at(-1))
      const size = axis === 'x' ? 'Width' : 'Height'
      const end = el ? places.get(el.dataset.slide!)! + el[`offset${size}`] + 16 : 0
      list.current?.scrollTo({ [axis === 'x' ? 'left' : 'top']: Math.max(0, end - list.current[`client${size}`]), behavior: calm || axis === 'y' ? 'instant' : 'smooth' })
    }
    // The table jumps, and its rows slide from where you saw them. Gliding there instead would start from the bottom, and could stop there.
    const jumped = (list.current?.[scrollKey] ?? 0) - scrolled.current
    const inView = list.current?.[axis === 'x' ? 'clientWidth' : 'clientHeight'] ?? 0
    if (calm || settled) return
    // Lets a movie that's being hidden go up in smoke before the others close in.
    const delay = items.length < before.places.size ? 180 : 0
    for (const el of items) {
      const from = before.places.get(el.dataset.slide!)
      if (from === undefined && before.hidden !== hidden) el.animate({ opacity: [0, 1] }, { duration: 400, easing: 'ease-in' }) // it's back
      const moved = from === undefined ? 0 : from - places.get(el.dataset.slide!)! + jumped
      if (jumped && Math.abs(moved) > inView) el.animate({ opacity: [0, 1] }, { duration: 280, easing: 'ease-out' }) // too far to follow
      else if (moved) el.animate([{ transform: `translate${axis.toUpperCase()}(${moved}px)` }, { transform: 'none' }], { duration: 280, delay, fill: 'backwards', easing: 'ease-out' })
    }
  })
}
