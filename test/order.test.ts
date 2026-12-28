import { expect, test } from 'bun:test'
import { mergeOrder, moveMovie } from '../src/order.ts'

test('nothing is new on a first visit', () => {
  expect(mergeOrder(['a', 'b'])).toEqual({ order: ['a', 'b'], fresh: [] })
})

test('new movies go first and are tagged; the saved order holds', () => {
  expect(mergeOrder(['a', 'b', 'n'], { order: ['b', 'a'], fresh: [] })).toEqual({ order: ['n', 'b', 'a'], fresh: ['n'] })
})

test('a movie that leaves and returns keeps its place and is not new', () => {
  const away = mergeOrder(['a', 'c'], { order: ['a', 'b', 'c'], fresh: ['b'] })
  expect(away).toEqual({ order: ['a', 'b', 'c'], fresh: [] })
  expect(mergeOrder(['a', 'b', 'c'], away)).toEqual({ order: ['a', 'b', 'c'], fresh: [] })
})

test('adding a theater does not flood the list with new movies', () => {
  const merged = mergeOrder(['x', 'a', 'n', 'y'], { order: ['a'], fresh: [] }, (id) => id === 'n')
  expect(merged).toEqual({ order: ['n', 'a', 'x', 'y'], fresh: ['n'] })
})

test('moving lands at the position you see, past movies that have left', () => {
  const order = ['a', 'gone', 'b', 'c']
  const playing = ['a', 'b', 'c']
  for (const id of playing) {
    for (const to of [0, 1, 2]) {
      const next = moveMovie(order, playing, id, to)
      expect(next.toSorted()).toEqual(order.toSorted())
      expect(next.filter((o) => playing.includes(o)).indexOf(id)).toBe(to)
    }
  }
})
