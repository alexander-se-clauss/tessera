import type { Facing } from '../../model/spriteActions'
import type { Point } from './actionReach'
import type { Walker } from './enemyMovement'

type Axis = 'x' | 'y'

/** The other axis must be longer by this many tiles. Otherwise a diagonal way would change the direction all the time. */
const TURN_ADVANTAGE = 0.5
/** A way counts as blocked if there is less room than this. An actor stops up to 1 px before an obstacle. */
const LOOK_AHEAD = 0.07
/** Hides rounding errors. */
const EPSILON = 1e-6

const facingOf = (axis: Axis, distance: number): Facing => (axis === 'x' ? (distance < 0 ? 'left' : 'right') : (distance < 0 ? 'up' : 'down'))

/** Goes to a place in four directions, without looking for a way around obstacles. All lengths are in tiles. */
export class Approach {
  /** A shorter distance counts as none. */
  private readonly tolerance: number
  private axis: Axis | null = null

  constructor(tolerance: number) {
    this.tolerance = tolerance
  }

  /** The direction along the longer distance. Small differences do not change it. */
  facing(way: Point): Facing {
    const axis = this.chooseAxis(way)
    return facingOf(axis, way[axis])
  }

  hasArrived({ x, y }: Point): boolean {
    return Math.abs(x) <= this.tolerance && Math.abs(y) <= this.tolerance
  }

  /** Goes up to `distance`. `wayOf` measures what is left. Returns whether the actor walked. */
  walk(distance: number, walker: Walker, wayOf: () => Point, isStopped: () => boolean = () => false): boolean {
    let rest = distance
    let hasWalked = false
    while (rest > EPSILON && !isStopped()) {
      const way = wayOf()
      const longer = this.chooseAxis(way)
      const axis = ([longer, longer === 'x' ? 'y' : 'x'] as const).find((candidate) => {
        const length = Math.min(Math.abs(way[candidate]), LOOK_AHEAD)
        return Math.abs(way[candidate]) > this.tolerance && walker.room(facingOf(candidate, way[candidate]), length) >= length - EPSILON
      })
      if (!axis) {
        if (!this.hasArrived(way)) walker.face(facingOf(longer, way[longer]))
        break
      }
      this.axis = axis
      const walked = walker.walk(facingOf(axis, way[axis]), Math.min(rest, Math.abs(way[axis])))
      if (walked <= EPSILON) break
      rest -= walked
      hasWalked = true
    }
    return hasWalked
  }

  private chooseAxis(way: Point): Axis {
    const x = Math.abs(way.x)
    const y = Math.abs(way.y)
    const longer = x >= y ? 'x' : 'y'
    const isCurrentDone = this.axis === null || Math.abs(way[this.axis]) <= this.tolerance
    if (isCurrentDone || Math.abs(way[longer]) > Math.abs(way[this.axis!]) + TURN_ADVANTAGE) this.axis = longer
    return this.axis!
  }
}
