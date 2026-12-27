import type { PlacementList } from './placements'
import type { GameMap, PlacedNpc } from './types'

export const npcList: PlacementList<PlacedNpc> = {
  of: (map) => map.npcs,
  replaceIn: (map, npcs) => ({ ...map, npcs }),
}

/**
 * The upper left corner of a frame in pixels of the map, relative to the cell of the NPC. The feet stand on the lower
 * edge of the cell, in the middle. A taller sprite reaches into the cells above. The editor and the game use the same place.
 */
export function npcFrameOffset(frame: { width: number; height: number }, { tileWidth, tileHeight }: Pick<GameMap, 'tileWidth' | 'tileHeight'>) {
  return { x: Math.round((tileWidth - frame.width) / 2), y: tileHeight - frame.height }
}
