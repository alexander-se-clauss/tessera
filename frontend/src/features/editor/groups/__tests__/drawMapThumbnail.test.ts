// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { stubCanvas } from '../../__tests__/harness/canvasStub'
import { makeComposedTileset, makeMap, makeTileset, tileImageUrl } from '../../__tests__/harness/fixtures'
import type { TileCell } from '../../model/types'
import { drawMapThumbnail } from '../drawMapThumbnail'

const layersWith = (background: TileCell[]) => makeMap(1, 'Map', {}, { background }).layers

describe('drawMapThumbnail', () => {
  it('draws the tiles that have an image and skips the others', async () => {
    const stub = stubCanvas({ damaged: ['/assets/damaged.png'] })
    const canvas = document.createElement('canvas')
    const tilesets = [
      makeComposedTileset(1, 'Good', [], [], { imageUrl: '/assets/good.png', columns: 4 }),
      makeComposedTileset(2, 'Damaged', [], [], { imageUrl: '/assets/damaged.png' }),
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
      { image: '/assets/good.png', source: [0, 0, 16, 16], target: [38, 10, 10, 9] },
    ])
  })

  it('hides the deleted pixels of a tile', async () => {
    const stub = stubCanvas()
    const canvas = document.createElement('canvas')
    const tileset = makeComposedTileset(1, 'Composed', [], [], { columns: 4, tileMap: { '1,0': { deletedPixels: ['3,2'] } } })
    await drawMapThumbnail(canvas, layersWith([{ x: 0, y: 0, tilesetId: 1, tileIndex: 1 }]), [tileset], 10)
    expect(stub.transparentOn(canvas)).toEqual(['3,2'])
    expect(stub.drawnOn(canvas)).toEqual([{ image: tileset.imageUrl, source: [16, 0, 16, 16], target: [0, 0, 10, 10] }])
  })

  it('draws sections of a composed tileset and complete images of an asset import', async () => {
    const stub = stubCanvas({ sizes: { [tileImageUrl(3, 5)]: { width: 32, height: 24 } } })
    const canvas = document.createElement('canvas')
    const tilesets = [
      makeComposedTileset(1, 'Composed', [], [], { imageUrl: '/assets/mixed.png', columns: 4 }),
      makeTileset(3, 'Import', 8, { columns: 4, rows: 2 }),
    ]
    await drawMapThumbnail(canvas, layersWith([
      { x: 0, y: 0, tilesetId: 1, tileIndex: 6 },
      { x: 1, y: 0, tilesetId: 3, tileIndex: 5 },
    ]), tilesets, 10)

    expect(stub.drawnOn(canvas)).toEqual([
      { image: '/assets/mixed.png', source: [32, 16, 16, 16], target: [0, 0, 10, 10] },
      { image: tileImageUrl(3, 5), source: [0, 0, 32, 24], target: [10, 0, 10, 10] },
    ])
  })

  it.each([[10, 8], [18, 16], [20, 16], [128, 100]])('covers every pixel of a filled map with %i x %i tiles', async (columns, rows) => {
    const stub = stubCanvas()
    const canvas = document.createElement('canvas')
    const scale = 96 / columns
    canvas.width = Math.round(columns * scale)
    canvas.height = Math.round(rows * scale)
    const tiles = Array.from({ length: columns * rows }, (_, index) => ({ x: index % columns, y: Math.floor(index / columns), tilesetId: 1, tileIndex: 0 }))
    await drawMapThumbnail(canvas, layersWith(tiles), [makeComposedTileset(1, 'Composed', [], [])], scale)

    const covered = new Set<number>()
    for (const { target: [left, top, width, height] } of stub.drawnOn(canvas)) {
      for (let y = top; y < Math.min(top + height, canvas.height); y += 1) {
        for (let x = left; x < Math.min(left + width, canvas.width); x += 1) covered.add(y * canvas.width + x)
      }
    }
    expect(covered.size).toBe(canvas.width * canvas.height)
  })

  it('skips tiles the map editor cannot show either', async () => {
    const stub = stubCanvas()
    const canvas = document.createElement('canvas')
    const tilesets = [
      makeComposedTileset(1, 'Without columns', [], [], { columns: 0 }),
      makeTileset(3, 'Import', 2),
    ]
    await drawMapThumbnail(canvas, layersWith([
      { x: 0, y: 0, tilesetId: 1, tileIndex: 0 },
      { x: 1, y: 0, tilesetId: 3, tileIndex: 7 },
    ]), tilesets, 10)
    expect(stub.drawnOn(canvas)).toEqual([])
  })

  it('draws nothing for a map without background tiles', async () => {
    const stub = stubCanvas()
    const canvas = document.createElement('canvas')
    await drawMapThumbnail(canvas, layersWith([]), [], 9.6)
    expect(stub.drawnOn(canvas)).toEqual([])
  })
})
