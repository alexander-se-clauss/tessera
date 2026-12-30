import { expect, test } from 'vitest'
import { makeMap } from '../../__tests__/harness/fixtures'
import { findNeighborMaps } from '../mapNeighbors'

const map = (gridCol: number, gridRow: number, mapGroupId = 1) =>
  makeMap(gridRow * 3 + gridCol, 'Map', { gridCol, gridRow, mapGroupId })
const NONE = { west: null, east: null, north: null, south: null, northwest: null, northeast: null, southwest: null, southeast: null }

test('TESS-508: finds all eight maps around the center of a full group', () => {
  const maps = [0, 1, 2].flatMap((row) => [0, 1, 2].map((col) => map(col, row)))
  const [northwest, north, northeast, west, , east, southwest, south, southeast] = maps
  expect(findNeighborMaps(maps[4], maps)).toEqual({ west, east, north, south, northwest, northeast, southwest, southeast })
})

test('TESS-508: a corner does not need a map at the edges beside it', () => {
  const southeast = map(2, 2)
  expect(findNeighborMaps(map(1, 1), [map(1, 1), southeast])).toEqual({ ...NONE, southeast })
})

test('maps of another group and maps further away are no neighbors', () => {
  expect(findNeighborMaps(map(1, 1), [map(0, 1, 2), map(0, 0, 2), map(3, 1), map(3, 3)])).toEqual(NONE)
})

test('ungrouped maps have no previews even with grid coordinates', () => {
  expect(findNeighborMaps(makeMap(1, 'Solo', { gridCol: 0, gridRow: 0 }), [
    makeMap(2, 'Other', { gridCol: 1, gridRow: 0 }),
  ])).toEqual({})
})
