import { describe, expect, it } from 'vitest'
import { groupsFromTileset, tilesFromTileset } from '../../assets/components/tilesetImportUtils'
import { buildTileHitboxMap } from '../../preview/collisionMetadata'
import { tileAssetKey } from '../../preview/engine/types'
import { layoutSlots } from '../groupLayout'
import { composedTileDefaultSolid } from '../mapEdits'
import { solidTileResult } from '../solidity'
import { findTileInGroups } from '../tileSettings'
import type { TileGroup, Tileset } from '../types'

/** What every reader of tile groups finds for the slots 0,0 1,0 and 2,0. The readers do not agree with each other. */
function read(changes: Partial<TileGroup>) {
  const tileset = {
    id: 1, name: 'Sheet', imageUrl: 'sheet.png', type: 'background', tileWidth: 16, tileHeight: 16, columns: 4, tiles: [],
    tileMap: { '0,0': {}, '1,0': {}, '2,0': {} },
    groups: [{ id: 'a', name: 'A', type: 'floor', metadata: { width: 3, height: 1 }, ...changes }],
  } as unknown as Tileset
  const indexes = [0, 1, 2]
  const hitboxes = buildTileHitboxMap([tileset])
  const [draft] = groupsFromTileset(tileset, tilesFromTileset(tileset))
  return {
    layout: layoutSlots(tileset.groups[0]).items.map(({ key, x }) => `${key} at ${x}`),
    objectSettings: indexes.map((index) => findTileInGroups(tileset, index)[0]?.settings?.solid),
    placementSolid: indexes.map((index) => composedTileDefaultSolid(tileset, index)),
    editorSolid: indexes.map((index) => solidTileResult([tileset], 1, index) !== null),
    previewSolid: indexes.map((index) => hitboxes.has(tileAssetKey(1, index)!)),
    dialogRefs: draft.tileRefs.map(({ tileId, x }) => `${tileId} at ${x}`),
    dialogSettings: draft.metadata.tileOverrides,
  }
}

const tileRefs = [{ tileId: 7, x: 2, y: 0 }, { tileId: 8, x: 1, y: 0 }]
const metadata = { width: 3, height: 1, tileOverrides: { 3: { solid: true }, 7: { solid: true }, 8: { solid: false } } }

describe('readers of tile groups', () => {
  it('pair references with tileRefSlots or with the position in tiles when the arrays are reordered', () => {
    expect(read({ tiles: ['2,0', '1,0', '0,0'], tileRefSlots: ['0,0', '1,0'], tileRefs, metadata })).toEqual({
      layout: ['2,0 at 0', '1,0 at 1', '0,0 at 2'],
      objectSettings: [true, false, true],
      placementSolid: [false, false, true],
      editorSolid: [false, false, true],
      previewSolid: [false, false, true],
      dialogRefs: ['3 at 0', '2 at 1', '1 at 2'],
      dialogSettings: { 1: { solid: true }, 2: { solid: false } },
    })
  })

  it('differ only in the settings of a tile that was appended without a reference', () => {
    expect(read({ tiles: ['0,0', '1,0', '2,0'], tileRefSlots: ['0,0', '1,0'], tileRefs, metadata })).toEqual({
      layout: ['0,0 at 2', '1,0 at 1', '2,0 at 0'],
      objectSettings: [true, false, true],
      placementSolid: [true, false, false],
      editorSolid: [true, false, false],
      previewSolid: [true, false, false],
      dialogRefs: ['1 at 2', '2 at 1', '3 at 0'],
      dialogSettings: { 1: { solid: true }, 2: { solid: false } },
    })
  })

  it('use the ID of the slot only for object settings when there are no references', () => {
    expect(read({ tiles: ['0,0', '1,0', '2,0'], metadata })).toEqual({
      layout: ['0,0 at 0', '1,0 at 1', '2,0 at 2'],
      objectSettings: [undefined, undefined, true],
      placementSolid: [false, false, false],
      editorSolid: [false, false, false],
      previewSolid: [false, false, false],
      dialogRefs: ['1 at 0', '2 at 1', '3 at 2'],
      dialogSettings: { 3: { solid: true } },
    })
  })

  it.each([[{}], [{ tiles: [] }], [{ tiles: [], tileRefs: [], tileRefSlots: [] }]])('find nothing in the empty group %o', (changes) => {
    expect(read(changes)).toEqual({
      layout: [],
      objectSettings: [undefined, undefined, undefined],
      placementSolid: [false, false, false],
      editorSolid: [false, false, false],
      previewSolid: [false, false, false],
      dialogRefs: [],
      dialogSettings: {},
    })
  })
})
