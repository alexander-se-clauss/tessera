// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { stubCanvas } from '../../__tests__/harness/canvasStub'
import { makeMap, makeTileset } from '../../__tests__/harness/fixtures'
import type { TileCell } from '../../model/types'
import { drawMapThumbnail, sourceRectForTile } from '../drawMapThumbnail'

const image = (src: string) => ({ src, naturalWidth: 64, naturalHeight: 32 })
const layersWith = (background: TileCell[]) => makeMap(1, 'Map', {}, { background }).layers

describe('sourceRectForTile', () => {
  it('cuts the tile out of the image of a composed tileset', () => {
    const tileset = makeTileset(1, 'Composed', 0, { imageUrl: '/assets/composed.png', columns: 4 })
    expect(sourceRectForTile(tileset, 6, image('http://localhost/assets/composed.png'))).toEqual({ x: 32, y: 16, w: 16, h: 16 })
  })

  it('derives the columns from the image when they are missing', () => {
    const tileset = makeTileset(1, 'Composed', 0, { imageUrl: '/assets/composed.png', columns: 0 })
    expect(sourceRectForTile(tileset, 5, image('http://localhost/assets/composed.png'))).toEqual({ x: 16, y: 16, w: 16, h: 16 })
  })

  it('uses the whole tile image of an asset import when its URL is absolute', () => {
    const tileset = makeTileset(1, 'Import', 2, { imageUrl: '' })
    const url = 'http://localhost/assets/tile.png'
    tileset.tiles[1].imageUrl = url
    expect(sourceRectForTile(tileset, 1, image(url))).toEqual({ x: 0, y: 0, w: 64, h: 32 })
  })

  it('cuts a section out of the tile image of an asset import when its URL is relative', () => {
    const tileset = makeTileset(1, 'Import', 2, { imageUrl: '' })
    expect(sourceRectForTile(tileset, 1, image('http://localhost/assets/1-1.png'))).toEqual({ x: 16, y: 0, w: 16, h: 16 })
  })
})

describe('drawMapThumbnail', () => {
  it('draws the tiles that have an image and skips the others', async () => {
    const stub = stubCanvas({ damaged: ['/assets/damaged.png'] })
    const canvas = document.createElement('canvas')
    const tilesets = [
      makeTileset(1, 'Good', 0, { imageUrl: '/assets/good.png', columns: 4 }),
      makeTileset(2, 'Damaged', 0, { imageUrl: '/assets/damaged.png' }),
    ]
    await drawMapThumbnail(canvas, layersWith([
      { x: 0, y: 0, tilesetId: 1, tileIndex: 1 },
      { x: 1, y: 0, tilesetId: 2, tileIndex: 0 },
      { x: 2, y: 0, tilesetId: 99, tileIndex: 0 },
      { x: 3, y: 0, tilesetId: null, tileIndex: 0 },
      { x: 4, y: 1, tilesetId: 1, tileIndex: 0 },
    ]), tilesets, 9.6)

    expect(stub.drawnOn(canvas)).toEqual([
      { image: '/assets/good.png', source: [16, 0, 16, 16], target: [0, 0, 10, 10] },
      { image: '/assets/good.png', source: [0, 0, 16, 16], target: [38, 10, 10, 10] },
    ])
  })

  it('draws nothing for a map without background tiles', async () => {
    const stub = stubCanvas()
    const canvas = document.createElement('canvas')
    await drawMapThumbnail(canvas, layersWith([]), [], 9.6)
    expect(stub.drawnOn(canvas)).toEqual([])
  })
})
