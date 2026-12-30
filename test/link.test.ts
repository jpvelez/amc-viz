import { expect, test } from 'bun:test'
import { fromQuery, LINK_DEFAULTS, toQuery, type Linked } from '../src/link.ts'

const known = { theaters: ['a', 'b'], movies: ['dune-1', 'debut-2'], hours: [480, 1800] as [number, number] }
const plain: Linked = { ...LINK_DEFAULTS, theaters: ['a'] }

test('a link brings back everything it was made from', () => {
  const full: Linked = { theaters: ['b', 'a'], view: 'grid', picks: ['debut-2', 'dune-1'], only: ['film', 'imax'], timeMode: 'ends', part: 'evening', timeWindow: [1050, 1500], sort: 'start' }
  for (const state of [plain, full]) expect(fromQuery(toQuery(state, '123'), known)).toEqual(state)
})

test('defaults are left out, and read back as defaults rather than as nothing', () => {
  expect(toQuery(plain)).toBe('?theaters=a&view=timeline')
  expect(fromQuery('?theaters=a', known)).toEqual(plain)
})

test('an older link changes only the view, and no link changes nothing', () => {
  expect(fromQuery('?view=grid', known)).toEqual({ view: 'grid' })
  expect(fromQuery('', known)).toEqual({})
})

test('what a link gets wrong is ignored', () => {
  expect(fromQuery('?theaters=a,closed&view=x&movies=gone,dune-1,dune-1&only=x&times=x&part=x&sort=x', known)).toEqual({ ...plain, picks: ['dune-1'] })
  for (const hours of ['23-17', '17-17.5', '0-23', '17-99', 'x']) expect(fromQuery(`?theaters=a&hours=${hours}`, known)).toEqual(plain)
  expect(fromQuery('?theaters=closed&movies=dune-1', known)).toEqual({})
})
