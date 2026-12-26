import type { Facing } from '../../model/spriteActions'
import type { EnemyMovement, EnemySenses } from '../../model/types'
import type { Point } from './actionReach'
import { Approach } from './Approach'
import { createMovement, type OwnMovement, type Random, type Walker } from './enemyMovement'

/** What the enemy can know about the player at the moment. */
export interface Quarry {
  /** From the center of the enemy to the center of the player, in tiles. */
  way(): Point
  /** Whether both stand side by side, so that the enemy can go no further. */
  isTouching(): boolean
  /** The side of the enemy on which a touching player is. */
  side(): Facing
  isInClearView(): boolean
}

type BehaviorOptions = {
  movement: EnemyMovement
  /** Null if the enemy never notices the player. */
  senses: EnemySenses | null
  /** The speed of the own movement, in tiles per second. */
  moveSpeed: number
  facing: Facing
  random: Random
}

/** In seconds. Without it, an enemy would turn back at every corner. */
const HIDDEN_BEFORE_GIVING_UP = 1
/** In seconds without progress. */
const BLOCKED_BEFORE_SETTLING = 1
/** Hides rounding errors at the border of a range. */
const EPSILON = 1e-6

/** Decides what an enemy does: its own movement, the reaction to the player, or the way back to its start. */
export class EnemyBehavior {
  private readonly options: BehaviorOptions
  private ownMovement: OwnMovement
  /** Set while the enemy knows where the player is. */
  private pursuit: { approach: Approach; hiddenFor: number } | null = null
  /** Set on the way back. */
  private wayBack: { approach: Approach; blockedFor: number } | null = null

  constructor(options: BehaviorOptions) {
    this.options = options
    this.ownMovement = this.startOwnMovement()
  }

  get hasNoticedPlayer(): boolean {
    return this.pursuit !== null
  }

  /** Returns whether the enemy walks. */
  update(dt: number, walker: Walker, quarry: Quarry): boolean {
    const { senses } = this.options
    if (senses) this.sense(senses, dt, quarry)
    if (senses && this.pursuit) return this.react(senses, this.pursuit.approach, dt, walker, quarry)
    if (senses && this.wayBack) return this.goBack(senses, this.wayBack, dt, walker)
    return this.ownMovement.update(dt, this.options.moveSpeed, walker)
  }

  private sense({ range, giveUpRange, needsClearView, reaction }: EnemySenses, dt: number, quarry: Quarry): void {
    const { x, y } = quarry.way()
    const distance = Math.hypot(x, y)
    const isHidden = () => needsClearView && !quarry.isInClearView()
    if (!this.pursuit) {
      if (distance > range + EPSILON || isHidden()) return
      this.pursuit = { approach: new Approach(0.02), hiddenFor: 0 }
      this.wayBack = null
      return
    }
    const isTooFar = distance > giveUpRange + EPSILON
    this.pursuit.hiddenFor = !isTooFar && isHidden() ? this.pursuit.hiddenFor + dt : 0
    if (!isTooFar && this.pursuit.hiddenFor < HIDDEN_BEFORE_GIVING_UP - EPSILON) return
    this.pursuit = null
    // An enemy that only turned is still on its own way.
    if (reaction === 'follow') this.wayBack = { approach: new Approach(EPSILON), blockedFor: 0 }
  }

  private react({ reaction, followSpeed }: EnemySenses, approach: Approach, dt: number, walker: Walker, quarry: Quarry): boolean {
    const hasWalked = reaction === 'follow' && approach.walk(followSpeed * dt, walker, () => quarry.way(), () => quarry.isTouching())
    if (quarry.isTouching()) walker.face(quarry.side())
    else if (reaction === 'turn') walker.face(approach.facing(quarry.way()))
    return hasWalked
  }

  private goBack({ followSpeed }: EnemySenses, wayBack: { approach: Approach; blockedFor: number }, dt: number, walker: Walker): boolean {
    const way = () => {
      const { x, y } = walker.offset()
      return { x: -x, y: -y }
    }
    const hasWalked = wayBack.approach.walk(followSpeed * dt, walker, way)
    wayBack.blockedFor = hasWalked ? 0 : wayBack.blockedFor + dt
    const hasArrived = wayBack.approach.hasArrived(way())
    if (!hasArrived && wayBack.blockedFor < BLOCKED_BEFORE_SETTLING - EPSILON) return hasWalked
    if (!hasArrived) walker.settle()
    this.wayBack = null
    this.ownMovement = this.startOwnMovement()
    return hasWalked
  }

  private startOwnMovement(): OwnMovement {
    const { movement, facing, random } = this.options
    return createMovement(movement, facing, random)
  }
}
