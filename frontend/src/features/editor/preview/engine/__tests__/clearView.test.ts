import { expect, it } from 'vitest'
import { makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import { hasClearView } from '../clearView'
import { CollisionMap } from '../CollisionMap'
import { ObjectCollisionMap } from '../ObjectCollisionMap'

const type = makeObjectType('crate', 'crate', 0)
const TYPES = new Map([['crate', { ...type, config: { ...type.config, defaultSolid: true } }]])
const map = makeMap(1, 'Test', { width: 8, height: 8 }, { collision: [{ x: 3, y: 1, tilesetId: null, tileIndex: 0 }], background: [{ x: 3, y: 3, tilesetId: 1, tileIndex: 0 }] })
const obstacles = {
  // Only the lower half of the fence is solid.
  collision: new CollisionMap(map, new Map([['1:0', { offsetX: 0, offsetY: 8, width: 16, height: 8 }]])),
  objects: new ObjectCollisionMap([makeObject('c', 'crate', 3, 5)], TYPES),
}
const isClear = (from: [number, number], to: [number, number]) => {
  const [a, b] = [{ x: from[0], y: from[1] }, { x: to[0], y: to[1] }]
  const views = [hasClearView(a, b, obstacles, map), hasClearView(b, a, obstacles, map)]
  expect(views[0]).toBe(views[1])
  return views[0]
}

it('is blocked by solid terrain and solid objects between two points', () => {
  expect(isClear([8, 24], [120, 24])).toBe(false)
  expect(isClear([8, 88], [120, 88])).toBe(false)
  expect(isClear([8, 8], [100, 40])).toBe(false)
  expect(isClear([56, 4], [56, 40])).toBe(false)
})

it('is free beside and in front of something solid, and along its edge', () => {
  expect(isClear([8, 8], [120, 8])).toBe(true)
  expect(isClear([8, 24], [40, 24])).toBe(true)
  expect(isClear([8, 32], [120, 32])).toBe(true)
})

it('uses the hitbox of a tile', () => {
  expect(isClear([8, 52], [120, 52])).toBe(true)
  expect(isClear([8, 60], [120, 60])).toBe(false)
})

it('ignores something solid in which one of the points is, and the outside of the map', () => {
  expect(isClear([56, 24], [120, 24])).toBe(true)
  expect(isClear([-20, 8], [8, 8])).toBe(true)
})
