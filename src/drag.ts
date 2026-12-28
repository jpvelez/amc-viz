import type { PointerEvent as ReactPointerEvent } from 'react'

const HOLD_MS = 300 // a finger has to rest this long, so swiping still scrolls
const SLOP = 6
const EDGE = 64

// iOS only lets a later touchmove listener stop scrolling if one like this was already there.
window.addEventListener('touchmove', () => {}, { passive: false })

// Call on pointerdown. Mouse: drags straight away. Touch: press and hold first.
// `list` is the scrolling element; the things being sorted are the [data-movie] elements inside it.
// Nothing moves in the page until the drop: items only slide with transforms, which keeps the touch alive.
export function dragToReorder(down: ReactPointerEvent<HTMLElement>, axis: 'x' | 'y', onDrop: (id: string, to: number) => void) {
  const item = down.currentTarget.closest<HTMLElement>('[data-movie]')
  const list = item?.closest<HTMLElement>('[data-reorder]')
  if (!item || !list || down.button !== 0 || !down.isPrimary || down.metaKey || down.ctrlKey) return

  const touch = down.pointerType !== 'mouse'
  const scrollKey = axis === 'x' ? 'scrollLeft' : 'scrollTop'
  const along = (e: { clientX: number; clientY: number }) => (axis === 'x' ? e.clientX : e.clientY)
  const span = (el: Element) => {
    const r = el.getBoundingClientRect()
    return axis === 'x' ? { start: r.left, size: r.width } : { start: r.top, size: r.height }
  }

  const { pointerId, clientX, clientY } = down
  const items = [...list.querySelectorAll<HTMLElement>('[data-movie]')]
  const from = items.indexOf(item)
  let pointer = along(down)
  const grabbedAt = pointer + list[scrollKey] // from the press, so a fast first move isn't lost
  let slots: { start: number; size: number }[] = []
  let to = from
  let dragging = false
  let frame = 0

  const start = () => {
    dragging = true
    slots = items.map((el) => ({ start: span(el).start + list[scrollKey], size: span(el).size }))
    for (const el of items) if (el !== item) el.style.transition = 'transform 150ms'
    item.dataset.dragging = ''
    frame = requestAnimationFrame(tick)
  }

  const place = () => {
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
    if (before > 0) list[scrollKey] -= Math.min(before, EDGE) / 5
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
    delete item.dataset.dragging
    // Letting go also counts as a click, which would pick the movie.
    const swallow = (e: Event) => { e.stopPropagation(); e.preventDefault() }
    window.addEventListener('click', swallow, { capture: true, once: true })
    setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 100)
    if (drop && to !== from) onDrop(item.dataset.movie!, to)
  }

  const hold = touch ? setTimeout(start, HOLD_MS) : undefined
  const listening = new AbortController()
  const { signal } = listening
  window.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pointerId) return
    pointer = along(e)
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
