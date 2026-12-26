import type { GameMap, MapGroup } from '../../model/types'
import type { PlayerState } from './PlayerState'

/** What the page "Map" needs to know about a map of the project. */
export type MapPlace = Pick<GameMap, 'id' | 'name' | 'mapGroupId' | 'gridCol' | 'gridRow'>
export type GridCell = { col: number; row: number }

export type MapOverview = {
  /** Name of the group whose layout is shown, or of the place if there is none. */
  heading: string
  kind: 'Dungeon' | 'World' | null
  /** Where the player really is. */
  place: string
  /** The cells with a map. Empty if there is no layout. */
  cells: GridCell[]
  /** Null if the position is not known or not in this layout. It is never guessed. */
  current: GridCell | null
  /** Why the layout or the position is missing. */
  notice: string | null
  dungeonItems: { map: boolean; compass: boolean } | null
}

/** Read again for every picture, so that nothing remains from the map before. */
export function mapOverview(map: MapPlace, groups: MapGroup[], maps: MapPlace[], { inventory }: Pick<PlayerState, 'inventory'>): MapOverview {
  const group = groups.find(({ id }) => id === map.mapGroupId) ?? null
  // The current map can be newer than the list.
  const cellsOf = ({ id }: MapGroup) => [...maps.filter((other) => other.id !== map.id), map]
    .filter(({ mapGroupId }) => mapGroupId === id).flatMap((other) => cellOf(other) ?? [])

  if (group && group.type !== 'area') {
    const cells = cellsOf(group)
    const current = cellOf(map)
    return {
      heading: group.name,
      kind: group.type === 'dungeon' ? 'Dungeon' : 'World',
      place: map.name,
      cells,
      current,
      notice: cells.length === 0 ? 'No layout yet' : current ? null : 'Not placed',
      dungeonItems: group.type === 'dungeon'
        ? { map: inventory.dungeonMaps[group.id] ?? false, compass: inventory.compasses[group.id] ?? false }
        : null,
    }
  }

  const place = { place: group ? `${group.name} - ${map.name}` : map.name, current: null, dungeonItems: null }
  const nothing = { ...place, heading: group?.name ?? map.name, kind: null, cells: [] }
  // It could be a dungeon, so the overworld would be a guess.
  if (map.mapGroupId !== null && !group) return { ...nothing, notice: 'Group not found' }

  const overworld = groups.find(({ isOverworld }) => isOverworld)
  if (!overworld) return { ...nothing, notice: 'No overworld yet' }
  const cells = cellsOf(overworld)
  return { ...place, heading: overworld.name, kind: 'World', cells, notice: cells.length === 0 ? 'No layout yet' : 'You are not on this map' }
}

function cellOf({ gridCol, gridRow }: MapPlace): GridCell | null {
  return gridCol === null || gridRow === null ? null : { col: gridCol, row: gridRow }
}

export type LayoutView = {
  cellWidth: number
  cellHeight: number
  /** The shown part of the layout. */
  minCol: number
  minRow: number
  cols: number
  rows: number
  /** The sides on which the layout goes on. */
  cut: { left: boolean; right: boolean; up: boolean; down: boolean }
}

/** From large to small. The shape is close to the one of a map in the preview. */
const CELL_SIZES = [[15, 12], [10, 8], [7, 6], [5, 4]] as const

/** The largest cells with which the whole layout fits. A very large layout is cut around the current cell. */
export function fitLayout(cells: GridCell[], current: GridCell | null, width: number, height: number): LayoutView {
  const [minCol, maxCol] = range(cells.map(({ col }) => col))
  const [minRow, maxRow] = range(cells.map(({ row }) => row))
  const cols = maxCol - minCol + 1
  const rows = maxRow - minRow + 1
  const [cellWidth, cellHeight] = CELL_SIZES.find(([w, h]) => cols * w <= width && rows * h <= height) ?? CELL_SIZES[CELL_SIZES.length - 1]
  const horizontal = cutAxis(minCol, cols, Math.floor(width / cellWidth), current?.col)
  const vertical = cutAxis(minRow, rows, Math.floor(height / cellHeight), current?.row)
  return {
    cellWidth, cellHeight,
    minCol: horizontal.start, cols: horizontal.count,
    minRow: vertical.start, rows: vertical.count,
    cut: { left: horizontal.before, right: horizontal.after, up: vertical.before, down: vertical.after },
  }
}

function cutAxis(min: number, size: number, space: number, current: number | undefined) {
  if (size <= space) return { start: min, count: size, before: false, after: false }
  const centered = (current ?? min + Math.floor(size / 2)) - Math.floor(space / 2)
  const start = Math.max(min, Math.min(centered, min + size - space))
  return { start, count: space, before: start > min, after: start + space < min + size }
}

/** Without `Math.min(...values)`, which is limited in the number of values. */
function range(values: number[]): [min: number, max: number] {
  return values.reduce<[number, number]>(([min, max], value) => [Math.min(min, value), Math.max(max, value)], [values[0], values[0]])
}
