import { describe, expect, it } from 'vitest'
import type { ExtractedTile, Tileset } from '../../../model/types'
import { appendAnimationFrame, changesTileImage, cleanAnimationRefs, clearImportOffsets, clearTileOverride, tileOverridesOf, updateTileOverride } from '../tileOverrideEdits'
import { groupsFromTileset, tilesFromTileset } from '../tilesetImportUtils'
import type { GroupDraft, TileOverride } from '../types'

function group(id: string, tileOverrides?: Record<string, TileOverride>): GroupDraft {
  return { id, name: id, type: 'environment', tileRefs: [], metadata: { width: 1, ...(tileOverrides ? { tileOverrides } : {}) } }
}

function tile(id: number): ExtractedTile {
  return { id, index: id + 10, hash: `existing-${id}`, imageUrl: '', sourceOccurrences: [] }
}

const frame = (tileId: number, x = 0, y = 0) => ({ tileId, tileIndex: tileId + 10, x, y })
const other = group('other', { 1: { solid: true } })

describe('cleanAnimationRefs', () => {
  it('removes the settings of the tile and its frames in other animations', () => {
    expect(cleanAnimationRefs({
      1: { solid: true },
      2: { animationFrames: [frame(2), frame(1), frame(3)], animationFrameTileIds: [2, 1, 3] },
    }, 1)).toEqual({ 2: { animationFrames: [frame(2), frame(3)], animationFrameTileIds: [2, 3] } })
  })

  it('keeps the first frame, even if it is the removed tile', () => {
    expect(cleanAnimationRefs({ 2: { animationFrames: [frame(1), frame(1)], animationFrameTileIds: [1, 1] } }, 1))
      .toEqual({ 2: { animationFrames: [frame(1)], animationFrameTileIds: [] } })
  })
})

describe('updateTileOverride', () => {
  it('merges the change into the settings of the tile', () => {
    const [next, untouched] = updateTileOverride([group('a', { 1: { solid: true }, 2: { solid: false } }), other], 'a', 1, { sourceOffsetX: 3 })
    expect(next.metadata).toEqual({ width: 1, tileOverrides: { 1: { solid: true, sourceOffsetX: 3 }, 2: { solid: false } } })
    expect(untouched).toBe(other)
  })

  it('creates the settings of an empty group', () => {
    expect(tileOverridesOf(updateTileOverride([group('a')], 'a', 1, { solid: true })[0])).toEqual({ 1: { solid: true } })
  })
})

describe('changesTileImage', () => {
  it.each(['blockedColors', 'deletedPixels', 'sourceOffsetX', 'sourceOffsetY', 'animationFrames', 'animationFrameTileIds', 'animationFrameDuration'])('is true for %s, also when it is removed', (key) => {
    expect(changesTileImage({ [key]: undefined })).toBe(true)
  })

  it('is false for the other settings', () => {
    expect(changesTileImage({ solid: true, collisionMask: [], tileType: 'wall', animationLoop: true })).toBe(false)
  })
})

describe('appendAnimationFrame', () => {
  const tiles = [tile(1), tile(2), tile(3)]

  it('starts an animation with the tile itself', () => {
    const [next, untouched] = appendAnimationFrame([group('a'), other], 'a', 1, frame(2, 4, 5), tiles)
    expect(tileOverridesOf(next)).toEqual({
      1: { animationFrames: [frame(1), frame(2, 4, 5)], animationFrameTileIds: [1, 2], animationFrameDuration: 120, animationLoop: true },
    })
    expect(untouched).toBe(other)
  })

  it('adds to the frames and keeps the duration', () => {
    const before = group('a', { 1: { solid: true, animationFrames: [frame(1), frame(2)], animationFrameDuration: 80 } })
    expect(tileOverridesOf(appendAnimationFrame([before], 'a', 1, frame(3), tiles)[0])['1']).toEqual({
      solid: true, animationFrames: [frame(1), frame(2), frame(3)], animationFrameTileIds: [1, 2, 3], animationFrameDuration: 80, animationLoop: true,
    })
  })

  it('has only the new frame when the tile does not exist', () => {
    expect(tileOverridesOf(appendAnimationFrame([group('a')], 'a', 8, frame(2), tiles)[0])['8'].animationFrames).toEqual([frame(2)])
  })
})

describe('clearTileOverride', () => {
  it('removes only the settings of the tile', () => {
    const [next, untouched] = clearTileOverride([group('a', { 1: { solid: true }, 2: { solid: false } }), other], 'a', 1)
    expect(tileOverridesOf(next)).toEqual({ 2: { solid: false } })
    expect(untouched).toBe(other)
  })
})

describe('settings after a change of the slot', () => {
  it('removes the offsets of the uploaded tile in all groups and keeps the rest', () => {
    const settings = { 1: { solid: true, sourceOffsetX: 3, sourceOffsetY: 2, animationFrames: [frame(1, 5, 6)] }, 2: { sourceOffsetX: 7 } }
    const without = group('c', { 2: { sourceOffsetX: 7 } })
    const next = clearImportOffsets([group('a', settings), group('b', settings), without], 1)
    const expected = { 1: { solid: true, animationFrames: [frame(1)] }, 2: { sourceOffsetX: 7 } }
    expect(next.map(tileOverridesOf).slice(0, 2)).toEqual([expected, expected])
    expect(next[2]).toBe(without)
  })

  it('TESS-142: gives the settings of a tile to the next one when a slot before it is empty', () => {
    const load = (slots: string[]) => {
      const tileset = {
        id: 1, name: 'Test', imageUrl: 'sheet.png', tileWidth: 16, tileHeight: 16, columns: 4, tiles: [],
        tileMap: Object.fromEntries(slots.map((slot) => [slot, {}])),
        groups: [{ id: 'a', name: 'a', type: 'floor', tiles: slots, metadata: { width: 4, tileOverrides: { 2: { solid: true } } } }],
      } as unknown as Tileset
      const tiles = tilesFromTileset(tileset)
      const [loaded] = groupsFromTileset(tileset, tiles)
      return tiles.filter((candidate) => tileOverridesOf(loaded)[String(candidate.id)]).map((candidate) => candidate.index)
    }
    expect(load(['0,0', '1,0', '2,0'])).toEqual([1])
    expect(load(['1,0', '2,0'])).toEqual([2])
  })
})
