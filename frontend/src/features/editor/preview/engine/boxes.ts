import type { Rect } from '../../model/itemActions'
import type { Facing } from '../../model/spriteActions'

/** Hides rounding errors, so that two boxes at the same edge do not overlap. */
const EPSILON = 1e-6
/** An actor stops up to 1 px before an obstacle. */
const TOUCH_GAP = 1

/** The space between two boxes along each axis. Negative where they overlap. */
function gaps(a: Rect, b: Rect) {
  return {
    x: Math.max(a.x - b.x - b.width, b.x - a.x - a.width),
    y: Math.max(a.y - b.y - b.height, b.y - a.y - a.height),
  }
}

export function areOverlapping(a: Rect, b: Rect): boolean {
  const { x, y } = gaps(a, b)
  return x < -EPSILON && y < -EPSILON
}

/** Whether the boxes overlap or stand side by side without a visible gap. Two corners that meet do not touch. */
export function areTouching(a: Rect, b: Rect): boolean {
  const { x, y } = gaps(a, b)
  return (x < TOUCH_GAP - EPSILON && y < -EPSILON) || (y < TOUCH_GAP - EPSILON && x < -EPSILON)
}

/** The free space between two boxes that are lined up horizontally or vertically. Null if they are not. */
export function gapInLine(a: Rect, b: Rect): number | null {
  const { x, y } = gaps(a, b)
  return Math.min(x, y) < -EPSILON ? Math.max(0, x, y) : null
}

/** The direction in which a box leaves another one on the shortest way. */
export function directionAway(box: Rect, from: Rect): Facing {
  const { x, y } = gaps(box, from)
  if (x > y) return box.x + box.width / 2 < from.x + from.width / 2 ? 'left' : 'right'
  return box.y + box.height / 2 < from.y + from.height / 2 ? 'up' : 'down'
}

/** How far a box can go before it leaves a map of this size. All lengths are in pixels. */
export function distanceToBorder({ x, y, width, height }: Rect, direction: Facing, size: { width: number; height: number }): number {
  return Math.max(0, { left: x, up: y, right: size.width - x - width, down: size.height - y - height }[direction])
}
