import { expect, test } from 'vitest'
import { makeTileset, PROPS_ID } from '../../__tests__/harness/fixtures'
import { solidTileResult } from '../solidity'

function terrain() {
  return makeTileset(PROPS_ID, 'Walls', 0, {
    columns: 3, tileMap: { '1,1': {} },
    groups: [{ id: 1, name: 'Walls', type: 'wall', tiles: ['1,1'], tileRefs: [{ tileId: 7, x: 0, y: 0 }] }],
  })
}

test('legacy tiles use their solid flag and metadata', () => {
  const tileset = makeTileset(1, 'Legacy', 2)
  tileset.tiles[1].metadata.solid = true
  expect(solidTileResult([tileset], 1, 0)).toBeNull()
  expect(solidTileResult([tileset], 1, 1)).toEqual({ tile: { metadata: { hitbox: undefined } }, tileset })
})

test('wall defaults, explicit group flags and per-tile overrides apply in order', () => {
  const tileset = terrain()
  const lookup = () => solidTileResult([tileset], PROPS_ID, 4)
  expect(lookup()).toBeTruthy()
  tileset.groups[0].solid = false
  expect(lookup()).toBeNull()
  tileset.groups[0].metadata = { tileOverrides: { 7: { solid: true } } }
  expect(lookup()).toBeTruthy()
})

test('a square collision mask bounds the solid pixels unless a hitbox is supplied', () => {
  const tileset = terrain()
  tileset.tileWidth = 12
  const collisionMask = [false, true, false, false]
  const lookup = () => solidTileResult([tileset], PROPS_ID, 4)?.tile?.metadata?.hitbox
  tileset.groups[0].metadata = { tileOverrides: { 7: { collisionMask } } }
  expect(lookup()).toEqual({ offsetX: 6, offsetY: 0, width: 6, height: 8 })
  const hitbox = { offsetX: 1, offsetY: 2, width: 3, height: 4 }
  tileset.groups[0].metadata = { tileOverrides: { 7: { collisionMask, hitbox } } }
  expect(lookup()).toEqual(hitbox)
})
