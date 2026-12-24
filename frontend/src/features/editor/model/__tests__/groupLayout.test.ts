import { describe, expect, it } from 'vitest'
import type { TileGroup } from '../types'
import { gridCells, layoutSlots, placeInGrid } from '../groupLayout'

const group = (width: number, height: number, changes: Partial<TileGroup> = {}): TileGroup => ({
  id: 'a', name: 'A', type: 'floor', metadata: { width, height }, ...changes,
})
const refs = (...cells: Array<[number, number]>) => cells.map(([x, y], index) => ({ tileId: index + 1, x, y }))
const cellsOf = (value: TileGroup) => gridCells(layoutSlots(value))

describe('layoutSlots', () => {
  it('fills the group in row order without saved positions', () => {
    expect(cellsOf(group(2, 1, { tiles: ['0,0', '1,0', '2,0'] }))).toEqual(['0,0', '1,0', '2,0', null])
  })

  it('places slots without a position in the free cells', () => {
    expect(cellsOf(group(3, 1, { tiles: ['0,0', '1,0', '4,0'], tileRefs: refs([0, 0], [2, 0]) }))).toEqual(['0,0', '4,0', '1,0'])
  })

  it('adds rows when there is no free cell', () => {
    const tiles = ['0,0', '1,0', '2,0', '3,0']
    expect(layoutSlots(group(2, 1, { tiles, tileRefs: refs([0, 0], [1, 0]) }))).toMatchObject({ width: 2, height: 2 })
  })

  it('shows two tiles that are saved on the same cell', () => {
    expect(cellsOf(group(2, 1, { tiles: ['0,0', '1,0'], tileRefs: refs([0, 0], [0, 0]) }))).toEqual(['0,0', '1,0'])
  })

  it('finds a position by its slot', () => {
    const value = group(3, 1, { tiles: ['5,0', '1,0', '0,0'], tileRefSlots: ['0,0', '1,0'], tileRefs: refs([2, 0], [1, 0]) })
    expect(cellsOf(value)).toEqual(['5,0', '1,0', '0,0'])
  })

  it('enlarges the group for positions outside', () => {
    expect(layoutSlots(group(1, 1, { tiles: ['0,0'], tileRefs: refs([2, 1]) }))).toMatchObject({ width: 3, height: 2 })
  })

  it('lists unplaced tiles without a cell', () => {
    const tileRefs = [{ tileId: 1, x: 0, y: 0 }, { tileId: 2, x: 3, y: 0, unplaced: true }]
    expect(layoutSlots(group(1, 1, { tiles: ['0,0', '1,0'], tileRefs })))
      .toEqual({ width: 1, height: 1, items: [{ key: '0,0', x: 0, y: 0 }], unplaced: [{ key: '1,0', x: 3, y: 0 }] })
  })

  it('shows a repeated slot once', () => {
    expect(cellsOf(group(2, 1, { tiles: ['0,0', '0,0'] }))).toEqual(['0,0', null])
  })
})

it('placeInGrid ignores positions with negative coordinates', () => {
  expect(placeInGrid(group(1, 1), [{ key: 1, x: -1, y: 0 }]).items).toEqual([{ key: 1, x: 0, y: 0 }])
})
