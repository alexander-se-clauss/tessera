import type { MapObject } from '../../model/types'
import type { CollisionMap } from './CollisionMap'
import { directionDelta } from './directionDelta'
import type { ObjectCollisionMap } from './ObjectCollisionMap'
import type { Direction } from './PlayerEntity'

const SECONDS_PER_TILE = 0.15

export type SlideObstacles = {
  map: { width: number; height: number }
  collision: Pick<CollisionMap, 'getHitbox'>
  /** The solid objects without the given one, so that a block does not block itself. */
  objectCollisionWithout: (objectId: string) => Pick<ObjectCollisionMap, 'isSolid'>
}

export type BlockSlide = { toX: number; toY: number; duration: number }

/** Where a pushed block slides to and for how many seconds, or null if it does not move. */
export function planBlockSlide(block: MapObject, direction: Direction, obstacles: SlideObstacles): BlockSlide | null {
  const pattern = block.properties.movement?.pattern
  if (pattern !== 'push_once' && pattern !== 'push_infinite') return null
  if (block.properties.pushDirections?.[direction] === false) return null

  const { map, collision } = obstacles
  const objectCollision = obstacles.objectCollisionWithout(block.id)
  const isCellBlocked = (x: number, y: number) =>
    x < 0 || x >= map.width || y < 0 || y >= map.height || Boolean(collision.getHitbox(x, y)) || objectCollision.isSolid(x, y)

  const delta = directionDelta(direction)
  let toX = block.x + delta.x
  let toY = block.y + delta.y
  if (isCellBlocked(toX, toY)) return null

  if (pattern === 'push_infinite') {
    while (!isCellBlocked(toX + delta.x, toY + delta.y)) {
      toX += delta.x
      toY += delta.y
    }
  }

  const distance = Math.max(Math.abs(toX - block.x), Math.abs(toY - block.y), 1)
  return { toX, toY, duration: distance * SECONDS_PER_TILE }
}
