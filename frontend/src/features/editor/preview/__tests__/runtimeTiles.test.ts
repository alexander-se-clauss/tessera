import { expect, it } from 'vitest'
import { makeComposedTileset, makeMap, makeTileset } from '../../__tests__/harness/fixtures'
import { mapWithTileSize, tileImageSources } from '../runtimeTiles'

it('uses a section of the sheet for each slot, with its pixel settings', () => {
  const tileMap = { '3,1': { deletedPixels: ['0,0'] }, '0,0': {} }
  const sheet = makeComposedTileset(10, 'Terrain', [], [], { columns: 4, tileWidth: 8, tileHeight: 24, tileMap })
  expect(tileImageSources(sheet)).toEqual({
    sheetTiles: [
      { key: '10:7', source: { x: 24, y: 24, width: 8, height: 24 }, pixels: { deletedPixels: ['0,0'] } },
      { key: '10:0', source: { x: 0, y: 0, width: 8, height: 24 }, pixels: {} },
    ],
  })
})

it.each([[undefined], [{}]])('uses the files of an older tileset with the tile map %j', (tileMap) => {
  expect(tileImageSources({ ...makeTileset(11, 'Old', 2), tileMap })).toEqual({
    singleTiles: [{ key: '11:0', imageUrl: '/assets/11-0.png' }, { key: '11:1', imageUrl: '/assets/11-1.png' }],
  })
})

it('gives the map the tile size of the first tileset', () => {
  const map = makeMap(1, 'Village')
  const normal = makeTileset(1, 'Normal', 0)
  const tall = makeTileset(2, 'Tall', 0, { tileHeight: 32 })
  expect(mapWithTileSize(map, [tall, normal])).toEqual({ ...map, tileHeight: 32 })
  expect(mapWithTileSize(map, [normal, tall])).toBe(map)
  expect(mapWithTileSize(map, [])).toBe(map)
})
