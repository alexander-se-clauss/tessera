import type { GameMap } from './types'

export const NEIGHBOR_EDGES = ['west', 'east', 'north', 'south'] as const
export const NEIGHBOR_CORNERS = ['northwest', 'northeast', 'southwest', 'southeast'] as const

export type NeighborCorner = (typeof NEIGHBOR_CORNERS)[number]
export type NeighborSide = (typeof NEIGHBOR_EDGES)[number] | NeighborCorner

/** The maps around a map on the grid of its group. A corner does not need a map at the edges beside it. */
export function findNeighborMaps(activeMap: GameMap, maps: GameMap[]): Partial<Record<NeighborSide, GameMap | null>> {
  const { mapGroupId, gridCol, gridRow } = activeMap
  if (mapGroupId == null || gridCol == null || gridRow == null) {
    return {}
  }
  const inSameGroup = maps.filter((map) => map.mapGroupId === mapGroupId)
  const at = (cols: number, rows: number) => inSameGroup.find((map) => map.gridCol === gridCol + cols && map.gridRow === gridRow + rows) ?? null
  return {
    west: at(-1, 0),
    east: at(1, 0),
    north: at(0, -1),
    south: at(0, 1),
    northwest: at(-1, -1),
    northeast: at(1, -1),
    southwest: at(-1, 1),
    southeast: at(1, 1),
  }
}
