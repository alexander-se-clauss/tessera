import { describe, expect, it } from 'vitest'
import type { ExtractedTile, SourceImage } from '../../../model/types'
import { addSourceRegionTiles, regionsAt, regionsBetween } from '../sourceRegionTiles'

const IMAGE: SourceImage = { id: 5, fileName: 'a.png', imageUrl: '/a.png', width: 64, height: 32 }
const source = (x: number, y = 0) => ({ imageId: 5, url: '/a.png', x, y, width: 16, height: 16 })
const region = (sourceX: number, sourceY = 0) => ({ sourceX, sourceY, width: 16, height: 16 })
const uploaded: ExtractedTile = {
  id: 7, index: 2, hash: 'existing-2', imageUrl: '/sheet.png', sourceOccurrences: [{ x: 32, y: 0 }], source: source(48, 0),
}

describe('regionsAt', () => {
  const at = (x: number, y: number, options: Partial<Parameters<typeof regionsAt>[1]> = {}) => (
    regionsAt({ x, y }, { image: { width: 70, height: 40 }, tile: { width: 16, height: 16 }, columns: 1, rows: 1, isSnapping: true, ...options })
      .map(({ sourceX, sourceY, width, height }) => `${sourceX},${sourceY} ${width}x${height}`)
  )

  it('selects the same tile for each of its pixels', () => {
    expect([at(16, 16), at(25, 20), at(31, 31)]).toEqual(Array(3).fill(['16,16 16x16']))
    const wide = { tile: { width: 32, height: 16 } }
    expect([at(32, 0, wide), at(50, 9, wide), at(63, 15, wide)]).toEqual(Array(3).fill(['32,0 32x16']))
  })

  it('selects only complete tiles at the edges', () => {
    expect(at(69, 39)).toEqual(['48,16 16x16'])
    expect(at(69, 39, { columns: 2, rows: 2 })).toEqual(['32,0 16x16', '48,0 16x16', '32,16 16x16', '48,16 16x16'])
    expect(at(5, 5, { columns: 6 })).toEqual(['0,0 16x16', '16,0 16x16', '32,0 16x16', '48,0 16x16'])
    expect(at(5, 5, { image: { width: 10, height: 40 } })).toEqual([])
  })

  it('starts at the pixel without the grid, and stays inside of the image', () => {
    expect(at(20, 3, { isSnapping: false })).toEqual(['20,3 16x16'])
    expect(at(69, 39, { isSnapping: false, columns: 2 })).toEqual(['38,24 16x16', '54,24 16x16'])
  })
})

describe('regionsBetween', () => {
  const between = (from: [number, number], to: [number, number], isSnapping: boolean, image = { width: 70, height: 40 }) => (
    regionsBetween({ x: from[0], y: from[1] }, { x: to[0], y: to[1] }, { image, tile: { width: 16, height: 16 }, isSnapping }).map(({ sourceX, sourceY }) => `${sourceX},${sourceY}`)
  )

  it('contains only complete tiles of the grid', () => {
    expect(between([69, 39], [40, 0], true)).toEqual(['32,0', '48,0', '32,16', '48,16'])
    expect(between([0, 0], [9, 9], true, { width: 10, height: 40 })).toEqual([])
  })

  it('without the grid, grows from the first pixel in both directions and stays inside of the image', () => {
    expect(between([5, 3], [20, 3], false)).toEqual(['5,3'])
    expect(between([5, 3], [21, 3], false)).toEqual(['5,3', '21,3'])
    expect(between([40, 3], [20, 3], false)).toEqual(['9,3', '25,3'])
    expect(between([40, 3], [-90, 3], false)).toEqual(['9,3', '25,3'])
    expect(between([5, 3], [500, 3], false)).toEqual(['5,3', '21,3', '37,3', '53,3'])
    expect(between([0, 0], [9, 9], false, { width: 10, height: 40 })).toEqual([])
  })

  it.each([true, false])('has at most 32 tiles per side (grid: %s)', (isSnapping) => {
    const large = { width: 1600, height: 16 }
    expect(between([0, 0], [1599, 0], isSnapping, large)).toHaveLength(32)
    expect(between([1599, 0], [0, 0], isSnapping, large).at(-1)).toBe('1584,0')
  })
})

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
