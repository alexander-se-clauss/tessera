import type { ActorImages, SpriteImage } from '../../model/actionDrawing'
import type { SpriteDefinition } from '../../model/sprite'
import type { Facing } from '../../model/spriteActions'
import { pushAnimation, resolveAnimation, stillWalkAnimation } from '../../model/spriteAnimation'
import type { MapObject, PlayerConfig } from '../../model/types'
import { Actor } from './Actor'
import type { CollisionMap } from './CollisionMap'
import type { InputHandler } from './InputHandler'
import type { ObjectCollisionMap } from './ObjectCollisionMap'

export type Direction = Facing
export type BorderCrossing = 'east' | 'west' | 'north' | 'south'

/** The actor that the keyboard moves. Only the player can push and be invincible. */
export class PlayerEntity extends Actor {
  invincibleTimer = 0
  readonly INVINCIBLE_DURATION = 0.8
  readonly FLASH_INTERVAL = 0.1

  private isShowingPush = false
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
    this.placeOnTile(spawnTileX, spawnTileY, tileW, tileH)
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
    if (moving) {
      // The speed is in tiles per second, and tiles are not always square.
      const tileSize = left || right ? this.tileW : this.tileH
      const obstacle = this.move(this.moveSpeed * tileSize * dt, collision, objectCollision)
      // The player can stop up to 1 px before an obstacle. Without the look ahead, a shorter step would end the push.
      isPushing = (obstacle ?? this.obstacleAhead(1, collision, objectCollision, this.overlappingObjects(objectCollision))) !== null
      if (obstacle && obstacle !== 'terrain') onBlockedObject?.(obstacle, this.direction)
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
    const shouldFlash = this.invincibleTimer > 0 && Math.floor(this.invincibleTimer / this.FLASH_INTERVAL) % 2 === 0
    if (!shouldFlash) super.drawAt(ctx, spriteImage, screenX, screenY)
  }
}
