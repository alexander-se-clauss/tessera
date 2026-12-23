import { expect, test } from 'vitest'
import { makeObject, makeObjectType, makeTileset, PROPS_ID } from '../../__tests__/harness/fixtures'
import { findSolidObjectAtCell, solidTileResult } from '../solidity'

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
  expect(solidTileResult([tileset], 1, 1)?.tile).toBe(tileset.tiles[1])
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

test('door state controls collision without a tileset fallback', () => {
  const door = makeObject('door', 'gate', 1, 0)
  door.properties.interaction = { type: 'door' }
  const lookup = () => findSolidObjectAtCell([door], [makeObjectType('gate', 'Gate', 4)], [], 1, 0)
  expect(lookup()).toBe(door)
  door.properties.currentState = 'open'
  expect(lookup()).toBeNull()
})

test('TESS-64 preserves object tileset fallback for passable groups and open doors', () => {
  const tileset = terrain()
  tileset.type = 'object'
  tileset.groups[0].solid = false
  const object = makeObject('1', 'gate', 0, 0)
  const type = makeObjectType('gate', 'Gate', 4)
  const lookup = () => findSolidObjectAtCell([object], [type], [tileset], 0, 0)
  expect(lookup()).toBe(object)
  object.properties.interaction = { type: 'door' }
  object.properties.currentState = 'open'
  expect(lookup()).toBe(object)
  object.properties.solidOverride = false
  expect(lookup()).toBeNull()
})

test('TESS-64 keeps a solid state passable with a false override', () => {
  const type = makeObjectType('gate', 'Gate', 4)
  type.config.isStateful = true
  type.config.stateDefs = [{ id: 'closed', name: 'Closed', collision: 'solid', sprite: { tileIndex: 4 } }]
  const gate = makeObject('1', 'gate', 0, 0)
  gate.properties.currentState = 'closed'
  gate.properties.solidOverride = false
  expect(findSolidObjectAtCell([gate], [type], [terrain()], 0, 0)).toBeNull()
})
