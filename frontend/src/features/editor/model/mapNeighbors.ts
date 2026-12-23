import type { GameMap } from './types'

export function findNeighborMaps(activeMap: GameMap, maps: GameMap[]) {
  if (activeMap.mapGroupId == null || activeMap.gridCol == null || activeMap.gridRow == null) {
    return {}
  }
  const inSameGroup = maps.filter((map) => map.mapGroupId === activeMap.mapGroupId)
  const at = (col: number, row: number) => inSameGroup.find((map) => map.gridCol === col && map.gridRow === row) ?? null
  return {
    west: at(activeMap.gridCol - 1, activeMap.gridRow),
    east: at(activeMap.gridCol + 1, activeMap.gridRow),
    north: at(activeMap.gridCol, activeMap.gridRow - 1),
    south: at(activeMap.gridCol, activeMap.gridRow + 1),
  }
}
