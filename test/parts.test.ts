import { expect, test } from 'bun:test'
import { partOf } from '../src/parts.ts'

test('5–9 is from 5:00 up to 9:00', () => {
  expect([1019, 1020, 1259, 1260].map(partOf)).toEqual(['afternoon', 'evening', 'evening', 'late'])
})
