import { describe, expect, it } from 'vitest'
import { makeComposedTileset, makeObjectType, makeTileset, PROPS_ID } from '../../__tests__/harness/fixtures'
import { buildTileHitboxMap } from '../../preview/collisionMetadata'
import { composedTileDefaultSolid } from '../mapEdits'
import { resolveObjectTypes } from '../objectSolidity'
import { solidTileResult } from '../solidity'
import type { TileGroup, Tileset } from '../types'

const TILE = 5 // slot 1,1 of 4 columns
const fullTile = { offsetX: 0, offsetY: 0, width: 10, height: 8 }

function sheet(groups: Array<Partial<TileGroup>>, changes: Partial<Tileset> = {}) {
  return makeComposedTileset(PROPS_ID, 'Sheet', ['1,1'], groups.map((group, index) => ({
    id: `group-${index}`, name: 'Group', type: 'floor', tiles: ['1,1'], tileRefs: [{ tileId: 77, x: 0, y: 0 }], ...group,
  })), { columns: 4, rows: 2, tileWidth: 10, tileHeight: 8, ...changes })
}

/** Whether the tile is solid for each entry point, and its hitbox in the editor and in the preview. */
function read(tileset: Tileset) {
  const editor = solidTileResult([tileset], PROPS_ID, TILE)
  const preview = buildTileHitboxMap([tileset]).get(`${PROPS_ID}:${TILE}`)
  return {
    solid: {
      editor: editor !== null,
      preview: preview !== undefined,
      placed: composedTileDefaultSolid(tileset, TILE),
      objectType: resolveObjectTypes([makeObjectType('tree', 'Tree', TILE)], [tileset])[0].config.defaultSolid,
    },
    hitbox: { editor: editor?.tile?.metadata?.hitbox, preview },
  }
}

const everywhere = (solid: boolean) => ({ editor: solid, preview: solid, placed: solid, objectType: solid })
const settings = (value: object) => ({ metadata: { tileOverrides: { 77: value } } })

describe('collision of a tile in the editor, the preview and for objects', () => {
  it.each<[string, Array<Partial<TileGroup>>, boolean]>([
    ['a floor group', [{}], false],
    ['a wall group', [{ type: 'wall' }], true],
    ['a solid default collision', [{ metadata: { defaultCollision: 'solid' } }], true],
    ['a wall group that is explicitly not solid', [{ type: 'wall', solid: false }], false],
    ['a wall group with explicit metadata', [{ type: 'wall', metadata: { solid: false } }], false],
    ['the group flag over its metadata', [{ solid: false, metadata: { solid: true } }], false],
    ['a tile that is explicitly not solid', [{ solid: true, ...settings({ solid: false }) }], false],
    ['a solid tile in a passable group', [{ solid: false, ...settings({ solid: true }) }], true],
    ['a tile without its own setting', [{ type: 'wall', ...settings({ solid: null }) }], true],
  ])('is the same for %s', (_, groups, solid) => {
    expect(read(sheet(groups)).solid).toEqual(everywhere(solid))
  })

  it('uses the default of an object tileset only for objects', () => {
    expect(read(sheet([{}], { type: 'object' })).solid).toEqual({ editor: false, preview: false, placed: true, objectType: true })
    expect(read(sheet([{ solid: false }], { type: 'object' })).solid).toEqual(everywhere(false))
  })

  it('uses the first group of a tile, but any solid group in the preview', () => {
    expect(read(sheet([{ solid: false }, { solid: true }])).solid).toEqual({ ...everywhere(false), preview: true })
    expect(read(sheet([{ solid: true }, { solid: false }])).solid).toEqual(everywhere(true))
  })

  it('uses the hitbox of the last solid group in the preview', () => {
    const hitbox = (offsetX: number) => ({ offsetX, offsetY: 0, width: 1, height: 1 })
    const groups = [1, 2].map((x) => ({ solid: true, ...settings({ hitbox: hitbox(x) }) }))
    expect(read(sheet(groups)).hitbox).toEqual({ editor: hitbox(1), preview: hitbox(2) })
  })

  it('uses every reference of a repeated slot in the preview, else the first one', () => {
    const group = {
      tiles: ['1,1', '1,1'], tileRefs: [{ tileId: 77, x: 0, y: 0 }, { tileId: 78, x: 1, y: 0 }],
      metadata: { tileOverrides: { 78: { solid: true } } },
    }
    expect(read(sheet([group])).solid).toEqual({ ...everywhere(false), preview: true })
  })

  it('uses solid tiles of the old format only in the editor when there is a tile map', () => {
    const legacy = makeTileset(PROPS_ID, 'Old', 6)
    legacy.tiles[TILE].metadata.solid = true
    expect(read(sheet([{}], { tiles: legacy.tiles })).solid).toEqual({ ...everywhere(false), editor: true })
    expect(read(legacy).solid).toEqual({ editor: true, preview: true, placed: false, objectType: false })
    expect(read({ ...legacy, tileMap: {} }).solid).toEqual({ editor: true, preview: true, placed: false, objectType: false })
  })

  it.each([
    ['empty', []],
    ['without a solid cell', [false, false, false, false]],
    ['that is not square', [true, false, true]],
  ])('uses the whole tile for a mask %s', (_, collisionMask) => {
    expect(read(sheet([{ solid: true, ...settings({ collisionMask }) }])).hitbox).toEqual({ editor: undefined, preview: fullTile })
  })

  it('reads the rows of a mask from the tileset dialog like a flat list', () => {
    const rows = Array.from({ length: 16 }, (_, y) => Array.from({ length: 16 }, (_, x) => x < 8 && y >= 8))
    const box = { offsetX: 0, offsetY: 4, width: 5, height: 4 }
    for (const collisionMask of [rows, rows.flat()]) {
      expect(read(sheet([{ solid: true, ...settings({ collisionMask }) }])).hitbox).toEqual({ editor: box, preview: box })
    }
  })

  it('fills up missing rows and cells like the tileset dialog', () => {
    const collisionMask = [...Array.from({ length: 7 }, () => []), Array(8).fill(true)]
    const top = { offsetX: 0, offsetY: 3, width: 5, height: 1 }
    expect(read(sheet([{ solid: true, ...settings({ collisionMask }) }])).hitbox).toEqual({ editor: top, preview: top })
  })

  it('rounds the box of a mask outwards and prefers a hitbox', () => {
    const collisionMask = Array.from({ length: 9 }, (_, index) => index === 4 || index === 8)
    const box = { offsetX: 3, offsetY: 2, width: 7, height: 6 }
    expect(read(sheet([{ solid: true, ...settings({ collisionMask }) }])).hitbox).toEqual({ editor: box, preview: box })
    const hitbox = { offsetX: 1, offsetY: 1, width: 2, height: 2 }
    expect(read(sheet([{ solid: true, ...settings({ collisionMask, hitbox }) }])).hitbox).toEqual({ editor: hitbox, preview: hitbox })
  })
})
