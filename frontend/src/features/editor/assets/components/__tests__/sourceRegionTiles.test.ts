import { describe, expect, it } from 'vitest'
import type { ExtractedTile } from '../../../model/types'
import { addSourceRegionTiles } from '../sourceRegionTiles'

const region = (sourceX: number, sourceY = 0, imageUrl = 'blob:a') => ({ sourceX, sourceY, width: 16, height: 16, imageUrl })
const existing: ExtractedTile = { id: 7, index: 2, hash: 'existing-2', imageUrl: 'blob:a', sourceOccurrences: [{ x: 32, y: 0 }] }

describe('addSourceRegionTiles', () => {
  it('creates tiles with the next free ids', () => {
    const { tiles, regionTiles } = addSourceRegionTiles([existing], [region(0), region(16, 5)])
    expect(regionTiles).toEqual([
      { id: 8, index: 7, hash: 'source-0-0-16-16', imageUrl: 'blob:a', sourceOccurrences: [{ x: 0, y: 0 }] },
      { id: 9, index: 8, hash: 'source-16-5-16-16', imageUrl: 'blob:a', sourceOccurrences: [{ x: 16, y: 5 }] },
    ])
    expect(tiles).toEqual([existing, ...regionTiles])
  })

  it('starts with id 1', () => {
    expect(addSourceRegionTiles([], [region(0)]).regionTiles[0]).toMatchObject({ id: 1, index: 0 })
  })

  it('keeps the tile of a region, also within one call', () => {
    const before = [existing]
    expect(addSourceRegionTiles(before, [region(32)])).toEqual({ tiles: before, regionTiles: [existing] })
    expect(addSourceRegionTiles(before, [region(32)]).tiles).toBe(before)
    expect(addSourceRegionTiles([], [region(0), region(0)]).regionTiles.map((tile) => tile.id)).toEqual([1, 1])
  })

  it('creates a tile for the same region of another image', () => {
    expect(addSourceRegionTiles([existing], [region(32, 0, 'blob:b')]).tiles).toHaveLength(2)
  })

  it('changes nothing without regions', () => {
    const before = [existing]
    expect(addSourceRegionTiles(before, [])).toEqual({ tiles: before, regionTiles: [] })
  })
})
