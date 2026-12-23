import type { GameMap, MapGroup, MapGroupRequest, MapGroupType } from './types'

const DEFAULT_GRID_SIZE = 4
const CELL_MAX_PX = 96
const CELL_MIN_WIDTH_PX = 60
const CELL_MIN_HEIGHT_PX = 48
/** Map size that sets the cell size of a group without maps. */
const EMPTY_GROUP_MAP_SIZE = { width: 10, height: 8 }

const GROUP_TYPE_ORDER: Record<MapGroupType, number> = { world: 0, dungeon: 1, area: 2 }

export type PlacedMap = GameMap & { gridCol: number; gridRow: number }
export type GridBounds = { minCol: number; maxCol: number; minRow: number; maxRow: number }

export function placedMapsOf(group: MapGroup, maps: GameMap[]): PlacedMap[] {
  return maps.filter((map): map is PlacedMap => map.mapGroupId === group.id && map.gridCol != null && map.gridRow != null)
}

/** Maps of the group that have no position yet. */
export function unplacedMapsOf(group: MapGroup, maps: GameMap[]): GameMap[] {
  return maps.filter((map) => map.mapGroupId === group.id && map.gridCol == null && map.gridRow == null)
}

/** Maps that can be placed without changing another group: unplaced maps of this group first, then maps without a group. */
export function placeableMaps(group: MapGroup, maps: GameMap[]): GameMap[] {
  return [...unplacedMapsOf(group, maps), ...maps.filter((map) => map.mapGroupId == null)]
}

/** The minimum size of the grid. */
export function gridSizeOf(group: MapGroup) {
  return { cols: group.minCols ?? DEFAULT_GRID_SIZE, rows: group.minRows ?? DEFAULT_GRID_SIZE }
}

/** The visible cells: at least the minimum size, extended to cover all placed maps. */
export function gridBounds(group: MapGroup, placedMaps: PlacedMap[]): GridBounds {
  const { cols, rows } = gridSizeOf(group)
  const [minCol, maxCol] = axisBounds(cols, placedMaps.map((map) => map.gridCol))
  const [minRow, maxRow] = axisBounds(rows, placedMaps.map((map) => map.gridRow))
  return { minCol, maxCol, minRow, maxRow }
}

function axisBounds(size: number, positions: number[]): [min: number, max: number] {
  const min = Math.min(0, ...positions)
  const max = Math.max(size - 1, ...positions)
  return [min, Math.max(max, min + size - 1)]
}

/** All cells have the same size, set by the largest placed map. `scale` is the size of one tile in pixels. */
export function gridCellSize(placedMaps: GameMap[]) {
  const sizes = placedMaps.length > 0 ? placedMaps : [EMPTY_GROUP_MAP_SIZE]
  const maxWidth = Math.max(...sizes.map((map) => map.width))
  const maxHeight = Math.max(...sizes.map((map) => map.height))
  const scale = CELL_MAX_PX / Math.max(maxWidth, maxHeight)
  return {
    scale,
    width: Math.max(CELL_MIN_WIDTH_PX, Math.round(maxWidth * scale)),
    height: Math.max(CELL_MIN_HEIGHT_PX, Math.round(maxHeight * scale)),
  }
}

/** Worlds first, then dungeons and areas, each by name. */
export function sortGroups(groups: MapGroup[]): MapGroup[] {
  return [...groups].sort((a, b) => GROUP_TYPE_ORDER[a.type] - GROUP_TYPE_ORDER[b.type] || a.name.localeCompare(b.name))
}

/** By name, with numbers in natural order: `map_2` before `map_10`. */
export function sortMaps(maps: GameMap[]): GameMap[] {
  return [...maps].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) || a.id - b.id)
}

export function toMapGroupRequest(group: MapGroup, changes: Partial<MapGroupRequest>): MapGroupRequest {
  const { cols, rows } = gridSizeOf(group)
  return { name: group.name, type: group.type, isOverworld: group.isOverworld, minCols: cols, minRows: rows, ...changes }
}
