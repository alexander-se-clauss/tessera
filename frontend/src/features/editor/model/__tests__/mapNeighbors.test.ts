import { expect, test } from 'vitest'
import { makeMap } from '../../__tests__/harness/fixtures'
import { findNeighborMaps } from '../mapNeighbors'

test('only direct neighbors in the same group appear on each side', () => {
  const map = (gridCol: number, gridRow: number, mapGroupId = 1) =>
    makeMap(gridRow * 3 + gridCol, 'Map', { gridCol, gridRow, mapGroupId })
  const west = map(0, 1)
  const east = map(2, 1)
  const north = map(1, 0)
  const south = map(1, 2)
  expect(findNeighborMaps(map(1, 1), [map(0, 1, 2), map(0, 0), west, east, north, south]))
    .toEqual({ west, east, north, south })
})

test('ungrouped maps have no previews even with grid coordinates', () => {
  expect(findNeighborMaps(makeMap(1, 'Solo', { gridCol: 0, gridRow: 0 }), [
    makeMap(2, 'Other', { gridCol: 1, gridRow: 0 }),
  ])).toEqual({})
})
