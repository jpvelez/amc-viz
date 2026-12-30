import type { PointerEvent as ReactPointerEvent } from 'react'

const HOLD_MS = 300 // a finger has to rest this long, so swiping still scrolls
const SLOP = 6
const EDGE = 64
const PULL = 16 // off the line this far, the movie comes out of the list and follows the pointer
const GAP = 16 // and this far past the list's edge, letting go hides it. A finger drifting while reordering stays short of it.

// iOS only lets a later touchmove listener stop scrolling if one like this was already there.
window.addEventListener('touchmove', () => {}, { passive: false })

// Call on pointerdown. Mouse: drags straight away. Touch: press and hold first.
// `list` is the scrolling element; the things being sorted are the [data-movie] elements inside it.
// Nothing moves in the page until the drop: items only slide with transforms, which keeps the touch alive.
// Pulling a movie out of the list, down from a row or right from a column, hides it instead.
export function dragToReorder(down: ReactPointerEvent<HTMLElement>, axis: 'x' | 'y', onDrop: (id: string, to: number) => void, onHide: (id: string, dragged: HTMLElement) => void) {
  const button = down.currentTarget
  const item = down.currentTarget.closest<HTMLElement>('[data-movie]')
  const list = item?.closest<HTMLElement>('[data-reorder]')
  if (!item || !list || down.button !== 0 || !down.isPrimary || down.metaKey || down.ctrlKey || down.altKey) return

  const touch = down.pointerType !== 'mouse'
  const scrollKey = axis === 'x' ? 'scrollLeft' : 'scrollTop'
  const along = (e: { clientX: number; clientY: number }) => (axis === 'x' ? e.clientX : e.clientY)
  const across = (e: { clientX: number; clientY: number }) => (axis === 'x' ? e.clientY : e.clientX)
  const span = (el: Element) => {
    const r = el.getBoundingClientRect()
    return axis === 'x' ? { start: r.left, size: r.width } : { start: r.top, size: r.height }
  }

  const { pointerId, clientX, clientY } = down
  const items = [...list.querySelectorAll<HTMLElement>('[data-movie]')]
  const from = items.indexOf(item)
  let pointer = along(down)
  let at = { x: clientX, y: clientY }
  const grabbedAt = pointer + list[scrollKey] // from the press, so a fast first move isn't lost
  let slots: { start: number; size: number }[] = []
  let to = from
  let dragging = false
  let armed = false // letting go now hides it
  let zone: HTMLElement | undefined
  let ghost: HTMLElement | undefined
  let edge = 0
  let grab = { x: 0, y: 0 }
  let frame = 0

  const start = () => {
    dragging = true
    slots = items.map((el) => ({ start: span(el).start + list[scrollKey], size: span(el).size }))
    for (const el of items) if (el !== item) el.style.transition = 'transform 150ms'
    item.dataset.dragging = ''
    addZone()
    frame = requestAnimationFrame(tick)
  }

  // Both sit on top of the page. The list would clip a movie leaving it.
  const addZone = () => {
    const box = list.getBoundingClientRect()
    const from = button.getBoundingClientRect()
    edge = axis === 'x' ? box.bottom : button.closest('th')!.getBoundingClientRect().right
    grab = { x: clientX - from.left, y: clientY - from.top }
    zone = document.createElement('div')
    zone.className = 'hide-zone'
    zone.textContent = 'Not interested'
    Object.assign(zone.style, axis === 'x'
      ? { left: `${box.left}px`, top: `${edge}px`, width: `${box.width}px`, height: '64px' }
      : { left: `${edge}px`, top: `${box.top}px`, width: '170px', height: `${box.height}px` })
    ghost = button.cloneNode(true) as HTMLElement
    ghost.className = 'drag-ghost'
    ghost.style.width = `${from.width}px`
    for (const el of [zone, ghost]) el.setAttribute('aria-hidden', 'true')
    ghost.hidden = true
    document.body.append(zone, ghost)
  }

  const place = () => {
    const off = across({ clientX: at.x, clientY: at.y })
    const pulled = off - across(down) > PULL
    armed = pulled && off > edge + GAP
    zone!.toggleAttribute('data-armed', armed)
    ghost!.hidden = !pulled
    ghost!.style.transform = `translate(${at.x - grab.x}px, ${at.y - grab.y}px)`
    item.style.opacity = pulled ? '0' : ''
    const me = slots[from]
    const last = slots[slots.length - 1]
    const gap = slots.length > 1 ? slots[1].start - slots[0].start - slots[0].size : 0
    const furthest = last.start + last.size - me.start - me.size
    const moved = Math.min(furthest, Math.max(slots[0].start - me.start, pointer + list[scrollKey] - grabbedAt))
    to = from
    items.forEach((el, i) => {
      const middle = slots[i].start + slots[i].size / 2
      let shift = 0
      if (i === from) shift = moved
      else if (armed) shift = i > from ? -me.size - gap : 0 // as it will be without this movie
      else if (i > from && me.start + me.size + moved > middle) { shift = -me.size - gap; to++ }
      else if (i < from && me.start + moved < middle) { shift = me.size + gap; to-- }
      el.style.transform = shift ? `translate${axis.toUpperCase()}(${shift}px)` : ''
    })
  }

  // Scrolls when held near either end.
  const tick = () => {
    const box = span(list)
    const before = box.start + EDGE - pointer
    const after = pointer - (box.start + box.size - EDGE)
    if (armed) { /* leaving the list, so it stays still */ }
    else if (before > 0) list[scrollKey] -= Math.min(before, EDGE) / 5
    else if (after > 0) list[scrollKey] += Math.min(after, EDGE) / 5
    place()
    frame = requestAnimationFrame(tick)
  }

  const finish = (drop: boolean) => {
    clearTimeout(hold)
    cancelAnimationFrame(frame)
    listening.abort()
    if (!dragging) return
    if (drop) place()
    for (const el of items) {
      el.style.transform = ''
      el.style.transition = ''
    }
    item.style.opacity = ''
    delete item.dataset.dragging
    zone?.remove()
    // Letting go also counts as a click, which would pick the movie.
    const swallow = (e: Event) => { e.stopPropagation(); e.preventDefault() }
    window.addEventListener('click', swallow, { capture: true, once: true })
    setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 100)
    if (drop && armed) {
      list.dataset.settled = ''
      onHide(item.dataset.movie!, ghost!)
    } else if (drop && to !== from) onDrop(item.dataset.movie!, to)
    ghost?.remove()
  }

  const hold = touch ? setTimeout(start, HOLD_MS) : undefined
  const listening = new AbortController()
  const { signal } = listening
  window.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pointerId) return
    pointer = along(e)
    at = { x: e.clientX, y: e.clientY }
    if (dragging || Math.hypot(e.clientX - clientX, e.clientY - clientY) < SLOP) return
    if (touch) finish(false)
    else start()
  }, { signal })
  window.addEventListener('pointerup', (e) => { if (e.pointerId === pointerId) finish(true) }, { signal })
  window.addEventListener('pointercancel', (e) => { if (e.pointerId === pointerId) finish(false) }, { signal })
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') finish(false) }, { signal })
  window.addEventListener('touchmove', (e) => { if (dragging) e.preventDefault() }, { signal, passive: false })
  window.addEventListener('contextmenu', (e) => { if (touch) e.preventDefault() }, { signal })
}
