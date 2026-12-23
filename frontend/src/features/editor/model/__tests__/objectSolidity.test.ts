import { expect, it } from 'vitest'
import { makeComposedTileset, makeObject, makeObjectType, makeTileset, PROPS_ID } from '../../__tests__/harness/fixtures'
import { ObjectCollisionMap } from '../../preview/engine/ObjectCollisionMap'
import { resolveObjectTypeSolidity } from '../objectSolidity'
import { findSolidObjectAtCell } from '../solidity'
import type { MapObject, ObjectType, TileGroup, Tileset } from '../types'

type Case = {
  group?: Partial<TileGroup>
  tileset?: Tileset
  config?: Partial<ObjectType['config']>
  properties?: Partial<MapObject['properties']>
}

const door = { type: 'door' } as const
const stateful: Case['config'] = {
  isStateful: true,
  stateDefs: [
    { id: 'closed', name: 'Closed', collision: 'solid', sprite: { tileIndex: 5 } },
    { id: 'open', name: 'Open', collision: 'passable', sprite: { tileIndex: 5 } },
  ],
}

/** An object at (2,1) that covers two cells. Its tile belongs to a group of an object tileset. */
function setup({ group, tileset, config, properties }: Case) {
  const sheet = tileset ?? makeComposedTileset(PROPS_ID, 'Props', ['1,1'], [{
    id: 'props', name: 'Props', type: 'floor', tiles: ['1,1'], tileRefs: [{ tileId: 77, x: 0, y: 0 }], ...group,
  }], { columns: 4, rows: 2, type: 'object' })
  const objectType = makeObjectType('gate', 'Gate', 5, 2)
  Object.assign(objectType.config, config)
  const object = makeObject('gate-1', 'gate', 2, 1)
  Object.assign(object.properties, properties)
  return { object, objectType, tilesets: [sheet] }
}

it.each<[string, Case, boolean]>([
  ['a group without a setting', {}, true],
  ['a solid group', { group: { solid: true } }, true],
  ['a group that is not solid', { group: { solid: false } }, false],
  ['a solid tile in a group that is not solid', { group: { solid: false, metadata: { tileOverrides: { 77: { solid: true } } } } }, true],
  ['a passable tile in a solid group', { group: { solid: true, metadata: { tileOverrides: { 77: { solid: false } } } } }, false],
  ['a tileset without a tile map', { tileset: makeTileset(PROPS_ID, 'Props', 6, { type: 'object' }) }, false],
  ['a solid object type', { group: { solid: false }, config: { defaultSolid: true } }, true],
  ['an object set to passable', { group: { solid: true }, properties: { solidOverride: false } }, false],
  ['an object set to solid', { group: { solid: false }, properties: { solidOverride: true } }, true],
  ['a closed door', { group: { solid: false }, properties: { interaction: door } }, true],
  ['an open door', { properties: { interaction: door, currentState: 'open' } }, false],
  ['a solid state of an object set to passable', { config: stateful, properties: { currentState: 'closed', solidOverride: false } }, true],
  ['a passable state', { config: stateful, properties: { currentState: 'open' } }, false],
  ['the first state by default', { group: { solid: false }, config: stateful }, true],
  ['a hidden object', { group: { solid: true }, properties: { visible: false } }, false],
])('TESS-64: the Collision tab and the preview agree on %s', (_name, given, solid) => {
  const { object, objectType, tilesets } = setup(given)
  const preview = new ObjectCollisionMap([object], new Map([['gate', resolveObjectTypeSolidity([objectType], tilesets)[0]]]))
  for (const [x, y, isCovered] of [[2, 1, true], [3, 1, true], [1, 1, false], [4, 1, false], [2, 0, false], [2, 2, false]] as const) {
    const expected = solid && isCovered ? object : null
    expect(preview.getSolidObjectAt(x, y)).toBe(expected)
    expect(findSolidObjectAtCell([object], [objectType], tilesets, x, y)).toBe(expected)
  }
})

it('uses the last solid object of a cell', () => {
  const { object, objectType, tilesets } = setup({})
  const above = { ...object, id: 'gate-2' }
  const preview = new ObjectCollisionMap([object, above], new Map([['gate', resolveObjectTypeSolidity([objectType], tilesets)[0]]]))
  expect(preview.getSolidObjectAt(2, 1)).toBe(above)
  expect(findSolidObjectAtCell([object, above], [objectType], tilesets, 2, 1)).toBe(above)
})
