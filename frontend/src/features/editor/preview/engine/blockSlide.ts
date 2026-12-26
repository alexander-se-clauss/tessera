import type { MapObject } from '../../model/types'
import type { CollisionMap } from './CollisionMap'
import { directionDelta } from './directionDelta'
import type { ObjectCollisionMap } from './ObjectCollisionMap'
import type { Direction } from './PlayerEntity'

/** Seconds per tile, if the project has no own value. */
export const DEFAULT_PUSH_DURATION = 0.15

export type SlideObstacles = {
  map: { width: number; height: number }
  collision: Pick<CollisionMap, 'getHitbox'>
  /** The solid objects without the given one, so that a block does not block itself. */
  objectCollisionWithout: (objectId: string) => Pick<ObjectCollisionMap, 'isSolid'>
  /** Whether the pushing player can follow the block for this number of cells. */
  canPlayerFollow: (cells: number) => boolean
}

/** Size of the block in cells. Its position is the upper left cell. */
export type BlockSpan = { x: number; y: number }

export type BlockSlide = { toX: number; toY: number; duration: number }

/** Where a pushed block slides to with the player behind it, and for how many seconds, or null if it does not move. */
export function planBlockSlide(block: MapObject, span: BlockSpan, direction: Direction, obstacles: SlideObstacles, secondsPerTile = DEFAULT_PUSH_DURATION): BlockSlide | null {
  const pattern = block.properties.movement?.pattern
  if (pattern !== 'push_once' && pattern !== 'push_infinite') return null
  if (block.properties.pushDirections?.[direction] === false) return null

  const { map, collision, canPlayerFollow } = obstacles
  const objectCollision = obstacles.objectCollisionWithout(block.id)
  const isCellBlocked = (x: number, y: number) =>
    x < 0 || x >= map.width || y < 0 || y >= map.height || Boolean(collision.getHitbox(x, y)) || objectCollision.isSolid(x, y)
  const isBlockedAt = (left: number, top: number) => {
    for (let y = top; y < top + span.y; y += 1) {
      for (let x = left; x < left + span.x; x += 1) {
        if (isCellBlocked(x, y)) return true
      }
    }
    return false
  }

  const delta = directionDelta(direction)
  let toX = block.x + delta.x
  let toY = block.y + delta.y
  let distance = 1
  if (isBlockedAt(toX, toY) || !canPlayerFollow(distance)) return null

  if (pattern === 'push_infinite') {
    while (!isBlockedAt(toX + delta.x, toY + delta.y) && canPlayerFollow(distance + 1)) {
      toX += delta.x
      toY += delta.y
      distance += 1
    }
  }

  return { toX, toY, duration: distance * secondsPerTile }
}
