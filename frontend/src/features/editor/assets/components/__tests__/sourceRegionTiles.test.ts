import { describe, expect, it } from 'vitest'
import type { ExtractedTile, SourceImage } from '../../../model/types'
import { addSourceRegionTiles } from '../sourceRegionTiles'

const IMAGE: SourceImage = { id: 5, fileName: 'a.png', imageUrl: '/a.png', width: 64, height: 32 }
const source = (x: number, y = 0) => ({ imageId: 5, url: '/a.png', x, y, width: 16, height: 16 })
const region = (sourceX: number, sourceY = 0) => ({ sourceX, sourceY, width: 16, height: 16 })
const uploaded: ExtractedTile = {
  id: 7, index: 2, hash: 'existing-2', imageUrl: '/sheet.png', sourceOccurrences: [{ x: 32, y: 0 }], source: source(48, 0),
}

describe('addSourceRegionTiles', () => {
  it('creates tiles with the next free ids and without a slot', () => {
    const { tiles, regionTiles } = addSourceRegionTiles([uploaded], [region(0), region(16, 5)], IMAGE)
    expect(regionTiles).toEqual([
      { id: 8, index: -1, hash: 'source-0-0-16-16', imageUrl: '/a.png', sourceOccurrences: [{ x: 0, y: 0 }], source: source(0, 0) },
      { id: 9, index: -1, hash: 'source-16-5-16-16', imageUrl: '/a.png', sourceOccurrences: [{ x: 16, y: 5 }], source: source(16, 5) },
    ])
    expect(tiles).toEqual([uploaded, ...regionTiles])
  })

  it('starts with id 1', () => {
    expect(addSourceRegionTiles([], [region(0)], IMAGE).regionTiles[0]).toMatchObject({ id: 1 })
  })

  it('keeps the tile of a region, also within one call', () => {
    const { tiles } = addSourceRegionTiles([], [region(32)], IMAGE)
    expect(addSourceRegionTiles(tiles, [region(32)], IMAGE)).toEqual({ tiles, regionTiles: tiles })
    expect(addSourceRegionTiles(tiles, [region(32)], IMAGE).tiles).toBe(tiles)
    expect(addSourceRegionTiles([], [region(0), region(0)], IMAGE).regionTiles.map((tile) => tile.id)).toEqual([1, 1])
  })

  it('creates a new tile for a region that was uploaded', () => {
    expect(addSourceRegionTiles([uploaded], [region(48)], IMAGE).regionTiles[0].id).toBe(8)
  })

  it('creates a tile for the same region of another image', () => {
    const { tiles } = addSourceRegionTiles([], [region(32)], IMAGE)
    expect(addSourceRegionTiles(tiles, [region(32)], { ...IMAGE, id: 6 }).tiles).toHaveLength(2)
  })

  it('changes nothing without regions', () => {
    const before = [uploaded]
    expect(addSourceRegionTiles(before, [], IMAGE)).toEqual({ tiles: before, regionTiles: [] })
  })
})
