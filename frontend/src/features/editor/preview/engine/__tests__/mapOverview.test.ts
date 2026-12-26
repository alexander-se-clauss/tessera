import { describe, expect, it } from 'vitest'
import { makeGroup } from '../../../__tests__/harness/fixtures'
import { fitLayout, type GridCell, mapOverview, type MapPlace } from '../mapOverview'
import { PlayerState } from '../PlayerState'

const place = (id: number, mapGroupId: number | null, gridCol: number | null = null, gridRow: number | null = null): MapPlace => (
  { id, name: `Map ${id}`, mapGroupId, gridCol, gridRow }
)
const WORLD = makeGroup(1, 'Hyland', 'world', { isOverworld: true })
const DUNGEON = makeGroup(2, 'Crypt', 'dungeon')
const AREA = makeGroup(3, 'Shops', 'area')
const GROUPS = [WORLD, DUNGEON, AREA]
const MAPS = [place(1, 1, 0, 0), place(2, 1, 2, 0), place(3, 2, 5, 5), place(4, 2, 5, 6), place(5, 3, 0, 0), place(6, null)]

const overview = (map: MapPlace, groups = GROUPS, maps = MAPS, state = new PlayerState()) => mapOverview(map, groups, maps, state)

describe('the overview', () => {
  it('shows the layout of the world with the current cell', () => {
    expect(overview(MAPS[1])).toEqual({
      heading: 'Hyland', kind: 'World', place: 'Map 2', cells: [{ col: 0, row: 0 }, { col: 2, row: 0 }], current: { col: 2, row: 0 }, notice: null, dungeonItems: null,
    })
  })

  it('shows the dungeon with the map and the compass that belong to it', () => {
    const state = new PlayerState()
    state.inventory.dungeonMaps[2] = true
    state.inventory.compasses[1] = true
    expect(overview(MAPS[3], GROUPS, MAPS, state)).toEqual({
      heading: 'Crypt', kind: 'Dungeon', place: 'Map 4', cells: [{ col: 5, row: 5 }, { col: 5, row: 6 }], current: { col: 5, row: 6 }, notice: null,
      dungeonItems: { map: true, compass: false },
    })
  })

  it.each([
    ['an area', MAPS[4], 'Shops - Map 5'],
    ['a map without a group', MAPS[5], 'Map 6'],
  ])('shows the overworld without a marker for %s', (_name, map, name) => {
    expect(overview(map)).toMatchObject({
      heading: 'Hyland', kind: 'World', place: name, cells: [{ col: 0, row: 0 }, { col: 2, row: 0 }], current: null, notice: 'You are not on this map',
    })
  })

  it.each([
    ['there is no overworld', MAPS[5], [DUNGEON], 'Map 6', 'No overworld yet'],
    ['another world is not the overworld', MAPS[4], [{ ...WORLD, isOverworld: false }, AREA], 'Shops', 'No overworld yet'],
    ['the group is not known', MAPS[2], [WORLD], 'Map 3', 'Group not found'],
  ])('says it when %s', (_name, map, groups, heading, notice) => {
    expect(overview(map, groups)).toMatchObject({ heading, notice, cells: [], current: null })
  })

  it('says it when the current map has no cell, or no map has one', () => {
    const unplaced = place(9, 2)
    expect(overview(unplaced)).toMatchObject({ heading: 'Crypt', cells: [{ col: 5, row: 5 }, { col: 5, row: 6 }], current: null, notice: 'Not placed' })
    expect(overview(unplaced, GROUPS, [unplaced])).toMatchObject({ heading: 'Crypt', cells: [], current: null, notice: 'No layout yet' })
    expect(overview(MAPS[5], GROUPS, [MAPS[5]])).toMatchObject({ heading: 'Hyland', cells: [], notice: 'No layout yet' })
  })

  it('uses the cell of the current map instead of an older one in the list', () => {
    expect(overview({ ...MAPS[0], gridCol: 1 })).toMatchObject({ cells: [{ col: 2, row: 0 }, { col: 1, row: 0 }], current: { col: 1, row: 0 } })
  })
})

describe('the size of the layout', () => {
  const grid = (cols: number, rows: number, minCol = 0): GridCell[] => (
    Array.from({ length: cols * rows }, (_, index) => ({ col: minCol + (index % cols), row: Math.floor(index / cols) }))
  )
  const NOT_CUT = { left: false, right: false, up: false, down: false }

  it.each([[1, 1, 15], [9, 3, 15], [13, 5, 10], [19, 7, 7], [27, 11, 5]])('fits %s×%s cells with a width of %s px', (cols, rows, cellWidth) => {
    expect(fitLayout(grid(cols, rows), null, 139, 45)).toMatchObject({ cellWidth, cols, rows, cut: NOT_CUT })
  })

  it('starts at the first used cell, also with negative positions', () => {
    expect(fitLayout([{ col: -3, row: -1 }, { col: 1, row: 2 }], null, 139, 45)).toMatchObject({ minCol: -3, minRow: -1, cols: 5, rows: 4 })
  })

  it.each([
    [0, 0, { left: false, right: true, up: false, down: true }],
    [50, 20, { left: true, right: true, up: true, down: true }],
    [99, 39, { left: true, right: false, up: true, down: false }],
  ])('is cut around the current cell %s, %s', (col, row, cut) => {
    const view = fitLayout(grid(100, 40), { col, row }, 139, 45)
    expect(view).toMatchObject({ cellWidth: 5, cols: 27, rows: 11, cut })
    expect(col >= view.minCol && col < view.minCol + view.cols && row >= view.minRow && row < view.minRow + view.rows).toBe(true)
  })
})
