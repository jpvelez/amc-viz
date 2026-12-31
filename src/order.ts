export type Order = {
  order: string[] // every movie this device has seen, including ones that have left
  fresh: string[] // movies still tagged "new"
}

// Movies this device hasn't seen go first, tagged as new. Ones that left keep their place in case they return.
// With no saved order this is a first visit, so nothing counts as new. Neither does a movie that is only here
// because a theater was added (`couldBeNew` is false): those go last, untagged.
// More than a few at once that are weeks away (`isFarOff`) would push everything else off the screen, so those stay
// tagged but go last too.
const A_FEW = 3
export function mergeOrder(playing: string[], saved?: Order, couldBeNew: (id: string) => boolean = () => true, isFarOff: (id: string) => boolean = () => false): Order {
  if (!saved?.order.length) return { order: playing, fresh: [] }
  const unseen = playing.filter((id) => !saved.order.includes(id))
  const added = unseen.filter(couldBeNew)
  const farOff = added.filter(isFarOff)
  const last = farOff.length > A_FEW ? farOff : []
  return {
    order: [...added.filter((id) => !last.includes(id)), ...saved.order, ...last, ...unseen.filter((id) => !couldBeNew(id))],
    fresh: [...added, ...saved.fresh.filter((id) => playing.includes(id))],
  }
}

// Moves a movie to position `to` among the ones now playing, without disturbing those that have left.
export function moveMovie(order: string[], playing: string[], id: string, to: number) {
  const others = order.filter((o) => o !== id)
  const visible = others.filter((o) => playing.includes(o))
  const at = to < visible.length ? others.indexOf(visible[to]) : others.indexOf(visible.at(-1)!) + 1
  return others.toSpliced(at, 0, id)
}
