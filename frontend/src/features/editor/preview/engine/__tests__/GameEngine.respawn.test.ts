import { expect, it } from 'vitest'
import { makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { ObjectType } from '../../../model/types'
import { createEngine, TILE } from './harness/createEngine'

const spikes: ObjectType = { ...makeObjectType('spikes', 'spikes', 0), category: 'hazard' }

it.each([
  ['the default box', { offsetX: 2, offsetY: 6, width: 12, height: 10 }, { width: 16, height: 16 }],
  ['a box at the feet of a tall sprite', { offsetX: 2, offsetY: 22, width: 12, height: 10 }, { width: 16, height: 32 }],
])('starts and respawns with %s in the tile of the entry point', (_name, collisionBox, frame) => {
  const { player, state, press, release, advance } = createEngine({
    map: makeMap(1, 'Test', { width: 10, height: 10, objects: [makeObject('a', 'spikes', 6, 3)] }),
    objectTypes: [spikes], spawn: { x: 3, y: 3 }, player: { collisionBox }, frame,
  })
  const start = [player.collisionX, player.collisionY]
  expect(start).toEqual([3 * TILE, 3 * TILE])
  expect([player.tileX, player.tileY]).toEqual([3, 3])

  state.health.currentHalfHearts = 1
  press('d')
  advance(0.5)
  expect(player.tileX).toBe(5)
  while (state.health.currentHalfHearts === 1) advance(0.02)
  release('d')

  expect(state.health.currentHalfHearts).toBe(6)
  expect([player.collisionX, player.collisionY]).toEqual(start)
})
