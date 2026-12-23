import { expect, it } from 'vitest'
import { makeComposedTileset, makeObjectType, makeTileset, PROPS_ID } from '../../__tests__/harness/fixtures'
import { resolveObjectTypeSolidity } from '../../model/objectSolidity'
import type { TileGroup } from '../../model/types'
import { buildTileHitboxMap } from '../collisionMetadata'

const box = { offsetX: 1, offsetY: 3, width: 4, height: 6 }
const fullTile = { offsetX: 0, offsetY: 0, width: 10, height: 8 }
const object = makeObjectType('tree', 'Tree', 5)

function sheet(group: Partial<TileGroup>, type: 'background' | 'object' = 'background') {
  return makeComposedTileset(PROPS_ID, 'Trees', ['1,1'], [{
    id: 'trees', name: 'Trees', type: 'floor', tiles: ['1,1'],
    tileRefs: [{ tileId: 77, x: 0, y: 0 }], ...group,
  }], { columns: 4, rows: 2, tileWidth: 10, tileHeight: 8, type })
}

it('uses legacy solid flags and explicit boxes without inferring object solidity', () => {
  const tileset = makeTileset(PROPS_ID, 'Trees', 6, { tileWidth: 10, tileHeight: 8 })
  tileset.tiles[0].metadata = { ...tileset.tiles[0].metadata, solid: false, hitbox: box }
  tileset.tiles[1].metadata = { ...tileset.tiles[1].metadata, solid: true, hitbox: box }
  tileset.tiles[5].metadata = { ...tileset.tiles[5].metadata, solid: true }
  const before = structuredClone(tileset)
  expect(buildTileHitboxMap([tileset])).toEqual(new Map([['20:1', box], ['20:5', fullTile]]))
  expect(resolveObjectTypeSolidity([object], [tileset])[0]).toBe(object)
  expect(tileset).toEqual(before)
})

it.each<[Partial<TileGroup>, boolean]>([
  [{ type: 'wall' }, true],
  [{ metadata: { defaultCollision: 'solid' } }, true],
  [{ type: 'wall', metadata: { solid: false } }, false],
  [{ solid: false, metadata: { solid: true } }, false],
  [{ solid: true, metadata: { tileOverrides: { 77: { solid: false } } } }, false],
  [{ solid: false, metadata: { tileOverrides: { 77: { solid: true } } } }, true],
])('resolves composed group and tile precedence for %j', (group, solid) => {
  const tileset = sheet(group)
  const before = structuredClone({ object, tileset })
  expect(buildTileHitboxMap([tileset]).get('20:5')).toEqual(solid ? fullTile : undefined)
  const [resolved] = resolveObjectTypeSolidity([object], [tileset])
  expect(resolved.config.defaultSolid).toBe(solid)
  expect({ object, tileset }).toEqual(before)
})

it('applies the object sheet default only to objects and keeps existing solid objects', () => {
  const tileset = sheet({}, 'object')
  expect(buildTileHitboxMap([tileset]).size).toBe(0)
  const [solid] = resolveObjectTypeSolidity([object], [tileset])
  expect(solid.config.defaultSolid).toBe(true)
  expect(resolveObjectTypeSolidity([solid], [sheet({ solid: false })])[0]).toBe(solid)
  expect(resolveObjectTypeSolidity([object], [sheet({ solid: false }, 'object')])[0]).toBe(object)
})

it('rounds sparse mask origins down and extents up unless a hitbox takes precedence', () => {
  const collisionMask = Array<boolean>(9).fill(false)
  collisionMask[4] = collisionMask[8] = true
  const masked = sheet({ solid: true, metadata: { tileOverrides: { 77: { collisionMask } } } })
  expect(buildTileHitboxMap([masked]).get('20:5')).toEqual({ offsetX: 3, offsetY: 2, width: 7, height: 6 })
  const explicit = sheet({ solid: true, metadata: { tileOverrides: { 77: { collisionMask, hitbox: box } } } })
  expect(buildTileHitboxMap([explicit]).get('20:5')).toEqual(box)
})

it.each([[], [false, false, false, false], [true, false, true]].map(collisionMask => ({ collisionMask })))(
  'uses the whole tile for an empty or invalid mask $collisionMask', ({ collisionMask }) => {
    const tileset = sheet({ solid: true, metadata: { tileOverrides: { 77: { collisionMask } } } })
    expect(buildTileHitboxMap([tileset]).get('20:5')).toEqual(fullTile)
  },
)
