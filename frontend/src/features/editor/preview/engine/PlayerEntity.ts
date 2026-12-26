import type { ActorImages, SpriteImage } from '../../model/actionDrawing'
import type { SpriteDefinition } from '../../model/sprite'
import type { Facing } from '../../model/spriteActions'
import { pushAnimation, resolveAnimation, stillWalkAnimation } from '../../model/spriteAnimation'
import type { MapObject, PlayerConfig } from '../../model/types'
import { Actor } from './Actor'
import { distanceToBorder } from './boxes'
import type { CollisionMap } from './CollisionMap'
import { directionDelta } from './directionDelta'
import { DEFAULT_INVINCIBLE_DURATION, isBlinkedOut, SHIFT } from './hurtReaction'
import type { InputHandler } from './InputHandler'
import type { ObjectCollisionMap } from './ObjectCollisionMap'

export type Direction = Facing
export type BorderCrossing = 'east' | 'west' | 'north' | 'south'

/** The actor that the keyboard moves. Only the player can push, be shifted and be invincible. */
export class PlayerEntity extends Actor {
  invincibleTimer = 0
  readonly invincibleDuration: number

  private isShowingPush = false
  /** The rest of the way in pixels. */
  private shift: { direction: Direction; rest: number } | null = null
  private readonly moveSpeed: number

  constructor(
    spawnTileX: number,
    spawnTileY: number,
    tileW: number,
    tileH: number,
    playerConfig: PlayerConfig,
    sprite: SpriteDefinition,
    heldImages?: ActorImages['held'],
  ) {
    super({ sprite, collisionBox: playerConfig.collisionBox, tileW, tileH, heldImages })
    this.moveSpeed = playerConfig.moveSpeed
    this.invincibleDuration = playerConfig.invincibleDuration ?? DEFAULT_INVINCIBLE_DURATION
    this.placeOnTile(spawnTileX, spawnTileY, tileW, tileH)
  }

  /** For a tick in which the player can neither move nor turn. */
  hold(dt: number): void {
    this.invincibleTimer = Math.max(0, this.invincibleTimer - dt)
  }

  /** Whether the player is just moved away from an enemy and cannot act. */
  get isShifted(): boolean {
    return this.shift !== null
  }

  startShift(direction: Direction): void {
    this.shift = { direction, rest: SHIFT.distance * this.tileSizeAlong(direction) }
  }

  endShift(): void {
    this.shift = null
  }

  /** Keeps the facing. The shift ends at the first obstacle and at the border of the map. */
  updateShift(dt: number, mapSize: { width: number; height: number }, collision: CollisionMap, objectCollision: ObjectCollisionMap): void {
    if (!this.shift) return
    const { direction, rest } = this.shift
    const wanted = Math.min(rest, (SHIFT.distance / SHIFT.duration) * this.tileSizeAlong(direction) * dt)
    const free = this.freeDistance(direction, Math.min(wanted, distanceToBorder(this.collisionBox, direction, mapSize)), collision, objectCollision)
    const delta = directionDelta(direction)
    this.setCollisionPosition(this.collisionX + delta.x * free, this.collisionY + delta.y * free)
    this.shift = free < wanted || rest - free <= 1e-6 ? null : { direction, rest: rest - free }
  }

  private tileSizeAlong(direction: Direction): number {
    return directionDelta(direction).x === 0 ? this.tileH : this.tileW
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
    if (moving) {
      // The speed is in tiles per second, and tiles are not always square.
      const tileSize = left || right ? this.tileW : this.tileH
      const obstacle = this.move(this.moveSpeed * tileSize * dt, collision, objectCollision)
      // The player can stop up to 1 px before an obstacle. Without the look ahead, a shorter step would end the push.
      const ahead = obstacle ?? this.obstacleAhead(1, collision, objectCollision, this.overlappingObjects(objectCollision))
      isPushing = ahead !== null && !(ahead instanceof Actor)
      if (obstacle && obstacle !== 'terrain' && !(obstacle instanceof Actor)) onBlockedObject?.(obstacle, this.direction)
    }

    this.updateAnimation(dt, moving, isPushing)
  }

  /**
   * Pushing has its own animation, and a push frame is replaced when the player stands again.
   * Without a push animation for the direction, pushing looks like walking or standing.
   */
  override updateAnimation(dt: number, moving: boolean, pushing = false): void {
    const push = pushing ? pushAnimation(this.sprite, this.direction) : null
    const wasShowingPush = this.isShowingPush
    this.isShowingPush = push !== null
    if (push) {
      this.hasWalked = true
      this.playAnimation(dt, push)
    } else if (wasShowingPush && !moving) {
      const still = stillWalkAnimation(this.sprite, this.direction)
      // Without a walk animation, the idle animation plays as before the first movement.
      this.hasWalked = still !== null
      this.playAnimation(dt, still ?? resolveAnimation(this.sprite, this.direction, false))
    } else {
      super.updateAnimation(dt, moving)
    }
  }

  override drawAt(ctx: CanvasRenderingContext2D, spriteImage: SpriteImage, screenX: number, screenY: number): void {
    if (!isBlinkedOut(this.invincibleTimer, this.invincibleDuration)) super.drawAt(ctx, spriteImage, screenX, screenY)
  }
}
