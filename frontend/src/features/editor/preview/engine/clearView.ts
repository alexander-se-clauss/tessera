import type { Rect } from '../../model/itemActions'
import type { Point } from './actionReach'
import type { CollisionMap } from './CollisionMap'
import type { TileSize } from './mapObjects'
import type { ObjectCollisionMap } from './ObjectCollisionMap'

/** Hides rounding errors, so that a line along an edge crosses nothing. */
const EPSILON = 1e-6

/** Whether no solid terrain and no solid object is between two points in world pixels. */
export function hasClearView(from: Point, to: Point, { collision, objects }: { collision: CollisionMap; objects: ObjectCollisionMap }, { tileWidth, tileHeight }: TileSize): boolean {
  const cells = (a: number, b: number, size: number) => ({ first: Math.floor(Math.min(a, b) / size), last: Math.floor(Math.max(a, b) / size) })
  const columns = cells(from.x, to.x, tileWidth)
  const rows = cells(from.y, to.y, tileHeight)
  for (let y = rows.first; y <= rows.last; y += 1) {
    for (let x = columns.first; x <= columns.last; x += 1) {
      const left = x * tileWidth
      const top = y * tileHeight
      const hitbox = collision.isOutOfBounds(x, y) ? null : collision.getTerrain(x, y)
      if (hitbox && hides({ x: left + hitbox.offsetX, y: top + hitbox.offsetY, width: hitbox.width, height: hitbox.height }, from, to)) return false
      if (objects.isSolid(x, y) && hides({ x: left, y: top, width: tileWidth, height: tileHeight }, from, to)) return false
    }
  }
  return true
}

/** Something can become solid where one of both stands. It hides nothing until they have left it. */
function hides(rect: Rect, from: Point, to: Point): boolean {
  return !isInside(rect, from) && !isInside(rect, to) && crosses(rect, from, to)
}

const isInside = ({ x, y, width, height }: Rect, point: Point) => point.x > x && point.x < x + width && point.y > y && point.y < y + height

/** Whether the line goes through the inside of the rectangle. */
function crosses({ x, y, width, height }: Rect, from: Point, to: Point): boolean {
  let enter = 0
  let leave = 1
  for (const [start, end, low, high] of [[from.x, to.x, x, x + width], [from.y, to.y, y, y + height]]) {
    const length = end - start
    if (Math.abs(length) < EPSILON) {
      if (start <= low + EPSILON || start >= high - EPSILON) return false
      continue
    }
    const [near, far] = [(low - start) / length, (high - start) / length].sort((a, b) => a - b)
    enter = Math.max(enter, near)
    leave = Math.min(leave, far)
  }
  return leave - enter > EPSILON
}
