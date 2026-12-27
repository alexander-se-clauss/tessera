import { expect, it } from 'vitest'
import { standingPosition, walkingAreaOf } from '../walkingArea'

const BOX = { offsetX: 2, offsetY: 6, width: 12, height: 10 }
const MAP = { width: 4, height: 3, tileWidth: 16, tileHeight: 16 }

it.each([
  ['an even height', BOX, { offsetX: 2, offsetY: 11, width: 12, height: 5 }],
  ['an odd height', { ...BOX, height: 9 }, { offsetX: 2, offsetY: 10, width: 12, height: 5 }],
  ['one pixel', { ...BOX, height: 1 }, { offsetX: 2, offsetY: 6, width: 12, height: 1 }],
])('TESS-443: is the lower half of a collision box with %s by default', (_name, collisionBox, expected) => {
  expect(walkingAreaOf({ collisionBox })).toEqual(expected)
  expect(walkingAreaOf({ collisionBox, walkingArea: null })).toEqual(expected)
  expect(walkingAreaOf({ collisionBox, walkingArea: BOX })).toBe(BOX)
})

it('TESS-443: stands in the middle of the lower edge of the cell', () => {
  expect(standingPosition({ x: 1, y: 2 }, { width: 12, height: 5 }, MAP)).toEqual({ x: 18, y: 43 })
})

it('TESS-443: keeps a large area within the map, but does not move a cell outside of it', () => {
  const area = { width: 20, height: 24 }
  expect(standingPosition({ x: 0, y: 0 }, area, MAP)).toEqual({ x: 0, y: 0 })
  expect(standingPosition({ x: 3, y: 2 }, area, MAP)).toEqual({ x: 44, y: 24 })
  expect(standingPosition({ x: 4, y: 0 }, area, MAP).x).toBeGreaterThan(44)
})
