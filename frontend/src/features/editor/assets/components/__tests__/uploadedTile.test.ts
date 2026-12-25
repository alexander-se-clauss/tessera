import { describe, expect, it } from 'vitest'
import type { ExtractedTile, SourceImage, Tileset } from '../../../model/types'
import { addSourceRegionTiles } from '../sourceRegionTiles'
import { tilesFromTileset } from '../tilesetImportUtils'
import { copyTile, isUploaded, regionToUpload, tileImage, withSlot, withTilesetImage, withUploadedFrames } from '../uploadedTile'

const image: SourceImage = { id: 5, fileName: 'trees.png', imageUrl: '/trees.png', width: 64, height: 64 }
const region = { sourceX: 20, sourceY: 7, width: 16, height: 16 }
const source = { imageId: 5, x: 20, y: 7, width: 16, height: 16 }

function sheet(tileMap: Tileset['tileMap'], imageUrl = '/sheet-1.png'): Tileset {
  return { id: 1, imageUrl, tileWidth: 16, tileHeight: 16, columns: 4, tiles: [], groups: [], tileMap } as unknown as Tileset
}

const regionTile = () => addSourceRegionTiles([], [region], image).tiles[0]
const shown = (tile: ExtractedTile) => { const { url, x, y } = tileImage(tile); return `${url} ${x},${y}` }

describe('a region of a source image', () => {
  it('has no slot and is drawn from the source image', () => {
    const tile = regionTile()
    expect(isUploaded(tile)).toBe(false)
    expect(tile.index).toBe(-1)
    expect(shown(tile)).toBe('/trees.png 20,7')
  })

  it('gets a slot with the upload, but is still drawn from the source image', () => {
    const tile = withSlot(regionTile(), '2,1', sheet({}))
    expect(isUploaded(tile)).toBe(true)
    expect(tile).toMatchObject({ id: 1, index: 6, imageUrl: '/sheet-1.png' })
    expect(shown(tile)).toBe('/trees.png 20,7')
    expect(regionToUpload(tile)).toEqual({ ...region, source: { imageId: 5, x: 20, y: 7 } })
  })

  it('keeps its image when another tile is uploaded, and gets it when it has a slot', () => {
    const [pending, uploaded] = withTilesetImage([regionTile(), withSlot(regionTile(), '0,0', sheet({}))], '/sheet-2.png')
    expect([pending.imageUrl, uploaded.imageUrl]).toEqual(['/trees.png', '/sheet-2.png'])
  })
})

describe('a tile of an existing sheet', () => {
  it('is drawn from its slot, also if its source is known', () => {
    const tiles = tilesFromTileset(sheet({ '1,2': { source }, '3,0': {} }))
    expect(tiles).toEqual([
      { id: 4, index: 3, hash: 'existing-3', imageUrl: '/sheet-1.png', sourceOccurrences: [{ x: 48, y: 0 }] },
      { id: 10, index: 9, hash: 'existing-9', imageUrl: '/sheet-1.png', sourceOccurrences: [{ x: 16, y: 32 }], source },
    ])
    expect(tiles.map(shown)).toEqual(['/sheet-1.png 48,0', '/sheet-1.png 16,32'])
    expect(tiles.map(regionToUpload)).toEqual([null, { ...region, source: { imageId: 5, x: 20, y: 7 } }])
  })

  it('is drawn from its own image in the old format, until it is uploaded', () => {
    const old = { ...sheet(undefined), tiles: [{ id: 1, extractedTileId: 70, index: 5, imageUrl: '/tile-5.png', metadata: {} }] } as unknown as Tileset
    const [tile] = tilesFromTileset(old)
    expect(tile).toEqual({ id: 70, index: 5, hash: 'existing-5', imageUrl: '/tile-5.png', hasOwnImage: true, sourceOccurrences: [{ x: 16, y: 16 }] })
    expect(shown(tile)).toBe('/tile-5.png 0,0')
    expect(shown(withTilesetImage([tile], '/sheet-2.png')[0])).toBe('/tile-5.png 0,0')
    expect(shown(withSlot(tile, '1,1', sheet({}, '/sheet-2.png')))).toBe('/sheet-2.png 16,16')
  })

  it('is uploaded as well when it is a hidden frame', () => {
    const tiles = tilesFromTileset(sheet({ '0,0': { animated: true, frameCount: 2 }, '1,0': {} }))
    expect(tiles.map((tile) => [tile.hash, isUploaded(tile), shown(tile)])).toEqual([
      ['existing-0', true, '/sheet-1.png 0,0'],
      ['existing-frame-1', true, '/sheet-1.png 16,0'],
    ])
  })

  it('has a copy without a slot that shows the same picture', () => {
    const [tile] = tilesFromTileset(sheet({ '3,0': { source } }))
    const copy = copyTile([tile], tile)
    expect([copy.id, copy.index, isUploaded(copy), shown(copy)]).toEqual([5, -1, false, '/sheet-1.png 48,0'])
  })
})

describe('frames after an upload', () => {
  const tiles = tilesFromTileset(sheet({ '0,0': {}, '1,0': {}, '2,0': {} }))
  const updated = (frameSlots?: Array<{ col: number; row: number }>) => sheet({ '0,0': { animated: true, frameCount: 3, frameSlots } }, '/sheet-2.png')

  it('get the new slots in the order of the frames, and all tiles the new image', () => {
    const next = withUploadedFrames(tiles, 1, [1, 3, 2], updated([{ col: 0, row: 0 }, { col: 1, row: 1 }, { col: 2, row: 1 }]))
    expect(next.map(({ id, index }) => [id, index])).toEqual([[1, 0], [2, 6], [3, 5]])
    expect(next.map(shown)).toEqual(['/sheet-2.png 0,0', '/sheet-2.png 32,16', '/sheet-2.png 16,16'])
  })

  it('keep their slots without new ones in the response', () => {
    expect(withUploadedFrames(tiles, 1, [1, 2, 3], updated()).map(({ index }) => index)).toEqual([0, 1, 2])
  })

  it('only get the new image when the tile was removed', () => {
    const next = withUploadedFrames(tiles, 99, [99, 2], updated([{ col: 0, row: 0 }, { col: 1, row: 1 }]))
    expect(next.map(({ index, imageUrl }) => [index, imageUrl])).toEqual([[0, '/sheet-2.png'], [1, '/sheet-2.png'], [2, '/sheet-2.png']])
  })
})
