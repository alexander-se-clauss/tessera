import type { LoadedMap } from './types'

type Position = { x: number; y: number }
type MapSize = Pick<LoadedMap, 'width' | 'height'>
/** Where the player stands on a cell. */
type PlaceOn = (cell: Position) => Position

/**
 * Where the player respawns on a map without a spawn point: at the preferred position, or else in the nearest safe cell.
 * All positions are in pixels. Without a safe cell, the preferred position is used anyway.
 */
export function safePosition(preferred: Position, map: MapSize, placeOn: PlaceOn, isSafe: (position: Position) => boolean): Position {
  return findSafePosition(preferred, map, placeOn, isSafe) ?? preferred
}

/** A checkpoint on a wholly unsafe map must fall back to the current map. */
export function findSafePosition(preferred: Position, map: MapSize, placeOn: PlaceOn, isSafe: (position: Position) => boolean): Position | undefined {
  if (isSafe(preferred)) return preferred
  const distance = ({ x, y }: Position) => Math.hypot(x - preferred.x, y - preferred.y)
  const cells = Array.from({ length: map.width * map.height }, (_, index) => placeOn({ x: index % map.width, y: Math.floor(index / map.width) }))
  return cells.sort((a, b) => distance(a) - distance(b)).find(isSafe)
}
