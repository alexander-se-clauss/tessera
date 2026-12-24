import { expect, it } from 'vitest'
import { makeMap, makeObject, makeObjectType } from '../../__tests__/harness/fixtures'
import { coveredCells, indexObjects, indexTiles } from '../mapCells'
import { findObjectAtCell, getCellDisplay } from '../utils'

const tile = (x: number, y: number, tileIndex: number) => ({ x, y, tilesetId: 1, tileIndex })

it('finds the same tiles as a search, also with two tiles on one cell', () => {
  const map = makeMap(1, 'Map', {}, { background: [tile(0, 0, 1), tile(1, 0, 2), tile(0, 0, 3)], collision: [tile(1, 0, 0)] })
  const index = indexTiles(map.layers)
  for (const [x, y] of [[0, 0], [1, 0], [0, 1]]) {
    const display = getCellDisplay(map, x, y, [])
    for (const layer of ['background', 'object', 'foreground', 'collision'] as const) {
      expect(index[layer]?.get(`${x},${y}`) ?? null).toBe(display[layer])
    }
  }
})

it('finds the same covered cells as a search, also without the object type', () => {
  const objects = [makeObject('table', '101', 1, 1), makeObject('unknown', '999', 0, 0)]
  const objectTypes = [makeObjectType('101', 'Table', 1, 2)]
  const covered = coveredCells(objects, objectTypes)
  for (let y = 0; y < 3; y += 1) {
    for (let x = 0; x < 4; x += 1) {
      expect(covered.has(`${x},${y}`)).toBe(findObjectAtCell(objects, objectTypes, x, y) !== null)
    }
  }
})

it('keeps the order of objects on one cell', () => {
  const objects = [makeObject('a', '1', 2, 2), makeObject('b', '1', 0, 0), makeObject('c', '1', 2, 2)]
  expect(indexObjects(objects).get('2,2')?.map((object) => object.id)).toEqual(['a', 'c'])
})
