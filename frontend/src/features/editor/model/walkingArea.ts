import type { CollisionBox, PlayerConfig } from './types'

type Position = { x: number; y: number }
type MapSize = { width: number; height: number; tileWidth: number; tileHeight: number }

/** The boxes of the player, without the rest of the configuration. */
export type PlayerBoxes = Pick<PlayerConfig, 'collisionBox' | 'walkingArea'>

/** The lower half of the collision box, for projects from before this setting. */
export function defaultWalkingArea({ offsetX, offsetY, width, height }: CollisionBox): CollisionBox {
  const half = Math.ceil(height / 2)
  return { offsetX, offsetY: offsetY + height - half, width, height: half }
}

/** The area around the feet that walls and solid objects stop. */
export function walkingAreaOf({ walkingArea, collisionBox }: PlayerBoxes): CollisionBox {
  return walkingArea ?? defaultWalkingArea(collisionBox)
}

/**
 * The upper left corner of the walking area in pixels when the player stands on the cell: in the middle, at the lower edge.
 * On a cell of the map, an area that is larger than the cell stays within the map.
 */
export function standingPosition({ x, y }: Position, area: { width: number; height: number }, map: MapSize): Position {
  const left = x * map.tileWidth + (map.tileWidth - area.width) / 2
  const top = (y + 1) * map.tileHeight - area.height
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) return { x: left, y: top }
  return {
    x: Math.max(0, Math.min(left, map.width * map.tileWidth - area.width)),
    y: Math.max(0, Math.min(top, map.height * map.tileHeight - area.height)),
  }
}
