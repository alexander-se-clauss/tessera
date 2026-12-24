import { expect, it } from 'vitest'
import { safePosition } from '../respawn'

const map = { width: 3, height: 2, tileWidth: 16, tileHeight: 16 }

it('keeps a safe position, also between two cells', () => {
  expect(safePosition({ x: 5, y: 7 }, map, () => true)).toEqual({ x: 5, y: 7 })
})

it('uses the nearest safe cell', () => {
  expect(safePosition({ x: 30, y: 2 }, map, ({ y }) => y === 16)).toEqual({ x: 32, y: 16 })
})

it('keeps the position when nothing is safe', () => {
  expect(safePosition({ x: 5, y: 7 }, map, () => false)).toEqual({ x: 5, y: 7 })
})
