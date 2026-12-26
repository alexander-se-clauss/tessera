import { FACINGS, type Facing } from '../../model/spriteActions'
import type { EnemyMovement } from '../../model/types'
import { directionDelta } from './directionDelta'

/** What the movement knows about its enemy. All lengths are in tiles. */
export interface Walker {
  /** Where the enemy is, measured from its start. */
  offset(): { x: number; y: number }
  /** How far it can go in the direction, at most `tiles`. */
  room(direction: Facing, tiles: number): number
  /** Turns into the direction and goes up to `tiles`, until something is in the way. Returns how far it went. */
  walk(direction: Facing, tiles: number): number
  /** Turns without walking. */
  face(direction: Facing): void
  /** Makes the current place the start. */
  settle(): void
}

/** Moves an enemy that has no other goal. */
export interface OwnMovement {
  /** Continues for `dt` seconds at a speed in tiles per second. Returns whether the enemy walks. */
  update(dt: number, speed: number, walker: Walker): boolean
}

/** A number from 0 up to, but not including, 1. */
export type Random = () => number

/** An enemy does not start walking for less than this, so that it does not tremble in a narrow place. */
const MIN_WALK = 0.25
const PAUSE = { min: 0.5, max: 2 }
const WALK = { min: 1, max: 3 }
/** Hides rounding errors. */
const EPSILON = 1e-6

export function createMovement(movement: EnemyMovement, facing: Facing, random: Random): OwnMovement {
  switch (movement.type) {
    case 'stand': return { update: (_dt, _speed, walker) => { walker.face(facing); return false } }
    case 'wander': return new Wander(movement.radius, random)
    case 'patrol': return new Patrol(movement.axis, movement.distance, facing)
  }
}

const between = ({ min, max }: { min: number; max: number }, random: Random) => min + (max - min) * random()

/** How far a way in the direction stays within a circle around the start. */
function reachInCircle({ x, y }: ReturnType<Walker['offset']>, direction: Facing, radius: number): number {
  const delta = directionDelta(direction)
  const along = x * delta.x + y * delta.y
  const across = x * delta.y + y * delta.x
  return Math.sqrt(Math.max(0, radius * radius - across * across)) - along
}

/** Pauses, goes a short way in a random direction, and pauses again. */
class Wander implements OwnMovement {
  private readonly radius: number
  private readonly random: Random
  /** Seconds until the next way. */
  private pause: number
  private way: { direction: Facing; rest: number } | null = null

  constructor(radius: number, random: Random) {
    this.radius = radius
    this.random = random
    this.pause = between(PAUSE, random)
  }

  update(dt: number, speed: number, walker: Walker): boolean {
    let rest = dt
    let isWalking = false
    // Every turn needs time, because a pause has a minimum length.
    while (rest > EPSILON) {
      if (this.way) {
        isWalking = true
        const wanted = Math.min(this.way.rest, speed * rest)
        const walked = walker.walk(this.way.direction, wanted)
        this.way.rest -= walked
        rest -= wanted / speed
        if (walked < wanted - EPSILON || this.way.rest <= EPSILON) this.startPause()
      } else {
        const waited = Math.min(this.pause, rest)
        this.pause -= waited
        rest -= waited
        if (this.pause <= EPSILON) this.chooseWay(walker)
        isWalking = this.way !== null
      }
    }
    return isWalking
  }

  private startPause(): void {
    this.way = null
    this.pause = between(PAUSE, this.random)
  }

  private chooseWay(walker: Walker): void {
    const ways = FACINGS.flatMap((direction) => {
      const reach = walker.room(direction, Math.min(WALK.max, reachInCircle(walker.offset(), direction, this.radius)))
      return reach >= MIN_WALK ? [{ direction, reach }] : []
    })
    if (ways.length === 0) {
      this.startPause()
      return
    }
    const { direction, reach } = ways[Math.floor(this.random() * ways.length)]
    this.way = { direction, rest: Math.min(between(WALK, this.random), reach) }
  }
}

const OPPOSITE: Record<Facing, Facing> = { up: 'down', down: 'up', left: 'right', right: 'left' }

/** Goes from the start to the end of its way and back, without pauses. */
class Patrol implements OwnMovement {
  private readonly distance: number
  /** The direction away from the start. */
  private readonly outward: Facing
  private direction: Facing

  constructor(axis: 'horizontal' | 'vertical', distance: number, facing: Facing) {
    const [first, second]: Facing[] = axis === 'horizontal' ? ['right', 'left'] : ['down', 'up']
    this.outward = facing === second ? second : first
    this.direction = this.outward
    this.distance = distance
  }

  update(dt: number, speed: number, walker: Walker): boolean {
    let rest = speed * dt
    let isWalking = false
    while (rest > EPSILON) {
      const wanted = Math.min(rest, this.left(walker, this.direction))
      // Without a way, the enemy keeps looking where it looks.
      const walked = wanted > EPSILON && walker.room(this.direction, wanted) > EPSILON ? walker.walk(this.direction, wanted) : 0
      rest -= walked
      if (walked > EPSILON) isWalking = true
      if (rest <= EPSILON) break
      const back = OPPOSITE[this.direction]
      const canTurn = walker.room(back, Math.min(MIN_WALK, this.left(walker, back))) >= MIN_WALK - EPSILON
      if (!canTurn) break
      this.direction = back
    }
    return isWalking
  }

  /** How far it is to the end of the way in this direction. */
  private left(walker: Walker, direction: Facing): number {
    const delta = directionDelta(this.outward)
    const { x, y } = walker.offset()
    const gone = x * delta.x + y * delta.y
    return Math.max(0, direction === this.outward ? this.distance - gone : gone)
  }
}
