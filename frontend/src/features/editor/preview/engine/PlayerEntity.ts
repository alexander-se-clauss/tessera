import { type ActorImages, drawFrame, type SpriteImage } from '../../model/actionDrawing'
import type { SpriteDefinition } from '../../model/sprite'
import type { Facing, PlacedFrame } from '../../model/spriteActions'
import { baseFrameOf, frameAt, framesToPlayOnce, pushAnimation, swimAnimation } from '../../model/spriteAnimation'
import type { MapObject, PlayerConfig } from '../../model/types'
import { walkingAreaOf } from '../../model/walkingArea'
import { Actor, type Obstacle } from './Actor'
import type { CollisionMap } from './CollisionMap'
import { DEFAULT_INVINCIBLE_DURATION } from './hurtReaction'
import type { InputHandler } from './InputHandler'
import type { ObjectCollisionMap } from './ObjectCollisionMap'

export type Direction = Facing
export type BorderCrossing = 'east' | 'west' | 'north' | 'south'

/** The actor that the keyboard moves. Only the player can push and be invincible. */
export class PlayerEntity extends Actor {
  invincibleTimer = 0
  readonly invincibleDuration: number

  /** Shows the swim animation instead of the normal one. */
  isInWater = false

  /** What the player walks against in this moment, also if it stands up to 1 px away. */
  walksAgainst: Obstacle | null = null
  /** Whether that has stopped the last movement. */
  isStopped = false

  /** Pushing or swimming. */
  private isShowingSpecial = false
  private readonly moveSpeed: number
  /** Replaces every other animation. The last frame stays until `endPlayOnce`. */
  private once: { tag: 'die' | 'drown'; frames: PlacedFrame[]; elapsed: number } | null = null

  constructor(
    tileW: number,
    tileH: number,
    playerConfig: PlayerConfig,
    sprite: SpriteDefinition,
    heldImages?: ActorImages['held'],
  ) {
    super({ sprite, collisionBox: playerConfig.collisionBox, walkingArea: walkingAreaOf(playerConfig), tileW, tileH, heldImages })
    this.moveSpeed = playerConfig.moveSpeed
    this.invincibleDuration = playerConfig.invincibleDuration ?? DEFAULT_INVINCIBLE_DURATION
  }

  /** Shows the state with the tag in the current direction. Returns false if there is nothing to show. */
  playOnce(tag: 'die' | 'drown'): boolean {
    const frames = framesToPlayOnce(this.sprite, tag, this.direction)
    if (frameAt(frames, 0) === null) return false
    this.once = { tag, frames, elapsed: 0 }
    return true
  }

  /** Returns whether the state is over. */
  updatePlayOnce(dt: number): boolean {
    if (!this.once) return true
    this.once.elapsed += dt * 1000
    return frameAt(this.once.frames, this.once.elapsed) === null
  }

  endPlayOnce(): void {
    this.once = null
  }

  get isDying(): boolean {
    return this.once?.tag === 'die'
  }

  get isDrowning(): boolean {
    return this.once?.tag === 'drown'
  }

  override drawAt(ctx: CanvasRenderingContext2D, spriteImage: SpriteImage, screenX: number, screenY: number): void {
    const frame = this.once && (frameAt(this.once.frames, this.once.elapsed) ?? this.once.frames.at(-1))
    if (!frame) {
      super.drawAt(ctx, spriteImage, screenX, screenY)
      return
    }
    drawFrame(ctx, frame, { images: { sprite: spriteImage, held: this.heldImages }, baseFrame: baseFrameOf(this.sprite), origin: { x: screenX, y: screenY } })
  }

  /** For a tick in which the player can neither move nor turn. */
  hold(dt: number): void {
    this.invincibleTimer = Math.max(0, this.invincibleTimer - dt)
  }

  update(
    dt: number,
    input: InputHandler,
    collision: CollisionMap,
    objectCollision?: ObjectCollisionMap,
    onBlockedObject?: (object: MapObject, direction: Direction) => boolean,
  ): void {
    if (this.invincibleTimer > 0) {
      this.invincibleTimer = Math.max(0, this.invincibleTimer - dt)
    }

    const left = input.isDown('a')
    const right = input.isDown('d')
    const up = input.isDown('w')
    const down = input.isDown('s')
    const moving = left || right || up || down

    if (left || right) {
      this.direction = right ? 'right' : 'left'
    } else if (up || down) {
      this.direction = down ? 'down' : 'up'
    }

    let isPushing = false
    this.walksAgainst = null
    this.isStopped = false
    if (moving) {
      // The speed is in tiles per second, and tiles are not always square.
      const tileSize = left || right ? this.tileW : this.tileH
      const obstacle = this.move(this.moveSpeed * tileSize * dt, collision, objectCollision)
      // The player can stop up to 1 px before an obstacle. Without the look ahead, a shorter step would end the push.
      const ahead = obstacle ?? this.obstacleAhead(1, collision, objectCollision, this.overlappingObjects(objectCollision))
      this.walksAgainst = ahead
      this.isStopped = obstacle !== null
      isPushing = ahead !== null && !(ahead instanceof Actor)
      if (obstacle && obstacle !== 'terrain' && !(obstacle instanceof Actor)) onBlockedObject?.(obstacle, this.direction)
    }

    this.updateAnimation(dt, moving, isPushing)
  }

  /**
   * Swimming and pushing have their own animations, and their frames are replaced when the player stands again.
   * Without such an animation for the direction, both look like walking or standing.
   */
  override updateAnimation(dt: number, moving: boolean, pushing = false): void {
    const swim = this.isInWater ? swimAnimation(this.sprite, this.direction, moving) : null
    const special = swim ?? (pushing ? pushAnimation(this.sprite, this.direction) : null)
    const wasShowingSpecial = this.isShowingSpecial
    this.isShowingSpecial = special !== null
    if (special) {
      this.hasWalked = true
      this.playAnimation(dt, special)
    } else if (wasShowingSpecial && !moving) {
      this.showStanding(dt)
    } else {
      super.updateAnimation(dt, moving)
    }
  }
}
