import { describe, expect, it } from 'vitest'
import { makeGroup, makeMap } from '../../__tests__/harness/fixtures'
import { gridBounds, gridCellSize, gridSizeOf, placedMapsOf, sortGroups, sortMaps, toMapGroupRequest, unplacedMaps } from '../mapGroups'
import type { MapGroup } from '../types'

const group = makeGroup(5, 'Overworld', 'world', { minCols: 3, minRows: 2 })
/** Like data from before the columns existed. The type does not allow it. */
const groupWithoutSize = { ...group, minCols: undefined, minRows: undefined } as unknown as MapGroup

const mapAt = (id: number, gridCol: number | null, gridRow: number | null, mapGroupId: number | null = group.id) =>
  makeMap(id, `Map ${id}`, { mapGroupId, gridCol, gridRow })

const boundsWith = (...positions: Array<[number, number]>) =>
  gridBounds(group, placedMapsOf(group, positions.map(([col, row], index) => mapAt(index + 1, col, row))))

describe('placed and unplaced maps', () => {
  const maps = [mapAt(1, 0, 0), mapAt(2, null, null), mapAt(3, 0, 0, 6), mapAt(4, null, null, 6), mapAt(5, null, null, null)]

  it('finds the maps of the group that have a position', () => {
    expect(placedMapsOf(group, maps).map((map) => map.id)).toEqual([1])
    expect(placedMapsOf(group, [])).toEqual([])
  })

  it('TESS-119: treats maps of every group as unplaced when they have no position', () => {
    expect(unplacedMaps(maps).map((map) => map.id)).toEqual([2, 4, 5])
  })

  it('treats a map with only a column or a row as neither', () => {
    const partial = [mapAt(1, 0, null), mapAt(2, null, 0)]
    expect(placedMapsOf(group, partial)).toEqual([])
    expect(unplacedMaps(partial)).toEqual([])
  })
})

describe('gridSizeOf', () => {
  it('uses the size of the group, or 4x4 when it is missing', () => {
    expect(gridSizeOf(group)).toEqual({ cols: 3, rows: 2 })
    expect(gridSizeOf(groupWithoutSize)).toEqual({ cols: 4, rows: 4 })
  })
})

describe('gridBounds', () => {
  it('has the minimum size without maps', () => {
    expect(boundsWith()).toEqual({ minCol: 0, maxCol: 2, minRow: 0, maxRow: 1 })
    expect(gridBounds(groupWithoutSize, [])).toEqual({ minCol: 0, maxCol: 3, minRow: 0, maxRow: 3 })
  })

  it('does not change for maps inside the minimum size', () => {
    expect(boundsWith([2, 1])).toEqual(boundsWith())
  })

  it('grows for maps outside the minimum size', () => {
    expect(boundsWith([5, 0], [0, 4])).toEqual({ minCol: 0, maxCol: 5, minRow: 0, maxRow: 4 })
  })

  it('grows to the left and top for negative positions and keeps the cells from 0 on', () => {
    expect(boundsWith([-2, -1])).toEqual({ minCol: -2, maxCol: 2, minRow: -1, maxRow: 1 })
  })
})

describe('gridCellSize', () => {
  const cellSizeFor = (...sizes: Array<[number, number]>) =>
    gridCellSize(sizes.map(([width, height], index) => makeMap(index + 1, 'Map', { width, height })))

  it('fits the largest width and height of all maps into 96 px', () => {
    expect(cellSizeFor([20, 10], [10, 16])).toEqual({ scale: 4.8, width: 96, height: 77 })
  })

  it('uses a map size of 10x8 without maps', () => {
    expect(cellSizeFor()).toEqual(cellSizeFor([10, 8]))
  })

  it('keeps a minimum size for long and narrow maps', () => {
    expect(cellSizeFor([96, 1])).toEqual({ scale: 1, width: 96, height: 48 })
    expect(cellSizeFor([1, 96])).toEqual({ scale: 1, width: 60, height: 96 })
  })
})

describe('sortGroups', () => {
  it('sorts by type and then by name, without changing the input', () => {
    const groups = [makeGroup(1, 'B', 'area'), makeGroup(2, 'A', 'area'), makeGroup(3, 'Z', 'world'), makeGroup(4, 'M', 'dungeon')]
    expect(sortGroups(groups).map((item) => item.name)).toEqual(['Z', 'M', 'A', 'B'])
    expect(groups.map((item) => item.name)).toEqual(['B', 'A', 'Z', 'M'])
  })
})

describe('sortMaps', () => {
  it('sorts by name with numbers in natural order, then by id, without changing the input', () => {
    const maps = [makeMap(1, 'map_10'), makeMap(4, 'Cave'), makeMap(2, 'map_2'), makeMap(3, 'Cave'), makeMap(5, 'map_1')]
    expect(sortMaps(maps).map((map) => map.id)).toEqual([3, 4, 5, 2, 1])
    expect(maps.map((map) => map.id)).toEqual([1, 4, 2, 3, 5])
  })
})

describe('toMapGroupRequest', () => {
  it('sends all fields of the group with the changes', () => {
    expect(toMapGroupRequest(group, { name: 'Kingdom' }))
      .toEqual({ name: 'Kingdom', type: 'world', isOverworld: false, minCols: 3, minRows: 2 })
    expect(toMapGroupRequest(group, { minCols: 7, minRows: 8 })).toMatchObject({ name: 'Overworld', minCols: 7, minRows: 8 })
  })

  it('sends 4x4 when the size is missing', () => {
    expect(toMapGroupRequest(groupWithoutSize, {})).toMatchObject({ minCols: 4, minRows: 4 })
  })
})
