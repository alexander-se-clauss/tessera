import { expect, it } from 'vitest'
import { safePosition } from '../respawn'

const map = { width: 3, height: 2 }
/** In the middle of the lower edge of a cell of 16×16 px, with an area of 12×5 px. */
const placeOn = ({ x, y }: { x: number; y: number }) => ({ x: x * 16 + 2, y: y * 16 + 11 })

it('keeps a safe position, also between two cells', () => {
  expect(safePosition({ x: 5, y: 7 }, map, placeOn, () => true)).toEqual({ x: 5, y: 7 })
})

it('uses the nearest safe cell', () => {
  expect(safePosition({ x: 30, y: 2 }, map, placeOn, ({ y }) => y === 27)).toEqual({ x: 34, y: 27 })
})

it('keeps the position when nothing is safe', () => {
  expect(safePosition({ x: 5, y: 7 }, map, placeOn, () => false)).toEqual({ x: 5, y: 7 })
})
