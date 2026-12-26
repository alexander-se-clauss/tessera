import { type ActorImages, drawActionStep, drawPlacedFrame, type SpriteImage } from '../../model/actionDrawing'
import type { SpriteDefinition, SpriteFrame } from '../../model/sprite'
import type { Facing, ResolvedVisualStep } from '../../model/spriteActions'
import { animationFrames, idlePose, placeFrame, pushAnimation, type ResolvedAnimation, resolveAnimation, stillWalkAnimation } from '../../model/spriteAnimation'
import type { MapObject, PlayerConfig } from '../../model/types'
import type { CollisionMap } from './CollisionMap'
import { directionDelta } from './directionDelta'
import type { InputHandler } from './InputHandler'
import type { ObjectCollisionMap } from './ObjectCollisionMap'

export type Direction = Facing
/** What stops the player: a solid object, or a cell of the collision layer or a tile with a hitbox. */
type Obstacle = MapObject | 'terrain'
export type BorderCrossing = 'east' | 'west' | 'north' | 'south'

export class PlayerEntity {
  pixelX = 0
  pixelY = 0
  direction: Direction = 'down'
  invincibleTimer = 0
  /** The step of a running action. It replaces the walk or idle animation. */
  actionStep: ResolvedVisualStep | null = null
  readonly INVINCIBLE_DURATION = 0.8
  readonly FLASH_INTERVAL = 0.1

  private animState = 'idle'
  private animMirrorX = false
  private frameIndex = 0
  private frameTimer = 0
  private hasWalked = false
  private isShowingPush = false

  private readonly tileW: number
  private readonly tileH: number
  private readonly moveSpeed: number
  private readonly collisionW: number
  private readonly collisionH: number
  private readonly boxOffsetX: number
  private readonly boxOffsetY: number
  private readonly sprite: SpriteDefinition
  private readonly heldImages: ActorImages['held']

  constructor(
    spawnTileX: number,
    spawnTileY: number,
    tileW: number,
    tileH: number,
    playerConfig: PlayerConfig,
    sprite: SpriteDefinition,
    heldImages: ActorImages['held'] = new Map(),
  ) {
    this.tileW = tileW
    this.tileH = tileH
    this.moveSpeed = playerConfig.moveSpeed
    this.collisionW = playerConfig.collisionBox.width
    this.collisionH = playerConfig.collisionBox.height
    this.sprite = sprite
    this.boxOffsetX = playerConfig.collisionBox.offsetX
    this.boxOffsetY = playerConfig.collisionBox.offsetY
    this.heldImages = heldImages
    this.placeOnTile(spawnTileX, spawnTileY, tileW, tileH)
  }

  get centerX(): number {
    return this.pixelX + this.sprite.baseFrameWidth / 2
  }

  get centerY(): number {
    return this.pixelY + this.sprite.baseFrameHeight / 2
  }

  get collisionX(): number {
    return this.pixelX + this.boxOffsetX
  }

  get collisionY(): number {
    return this.pixelY + this.boxOffsetY
  }

  get collisionWidth(): number {
    return this.collisionW
  }

  get collisionHeight(): number {
    return this.collisionH
  }

  get collisionBox(): { x: number; y: number; width: number; height: number } {
    return { x: this.collisionX, y: this.collisionY, width: this.collisionW, height: this.collisionH }
  }

  get collisionOffsetX(): number {
    return this.boxOffsetX
  }

  get collisionOffsetY(): number {
    return this.boxOffsetY
  }

  get tileX(): number {
    return Math.floor(this.collisionX / this.tileW)
  }

  get tileY(): number {
    return Math.floor(this.collisionY / this.tileH)
  }

  /** Puts the collision box, not the sprite, into the upper left corner of the tile. Used for start and respawn. */
  placeOnTile(tileX: number, tileY: number, tileW: number, tileH: number): void {
    this.setCollisionPosition(tileX * tileW, tileY * tileH)
  }

  setCollisionPosition(x: number, y: number): void {
    this.pixelX = x - this.boxOffsetX
    this.pixelY = y - this.boxOffsetY
  }

  clampCollisionWithin(mapPixelW: number, mapPixelH: number): void {
    const x = Math.max(0, Math.min(this.collisionX, mapPixelW - this.collisionW))
    const y = Math.max(0, Math.min(this.collisionY, mapPixelH - this.collisionH))
    this.setCollisionPosition(x, y)
  }

  /** Whether the collision box would overlap a solid tile or object with its upper left corner at the position. */
  isBlockedAt(x: number, y: number, collision: CollisionMap, objectCollision: ObjectCollisionMap, ignored?: readonly MapObject[]): boolean {
    if (this.collidesAt(x - this.boxOffsetX, y - this.boxOffsetY, collision)) return true
    return objectCollision.getCollidingObjectForBox(x, y, x + this.collisionW - 1, y + this.collisionH - 1, this.tileW, this.tileH, ignored) !== null
  }

  /**
   * How many of the pixels the collision box can move from its position before something solid is in the way.
   * As in normal movement, an object that the player already overlaps does not block.
   */
  freeDistance(direction: Direction, distance: number, collision: CollisionMap, objectCollision: ObjectCollisionMap): number {
    const delta = directionDelta(direction)
    const leaving = this.overlappingObjects(objectCollision)
    let free = 0
    while (free < distance) {
      const next = Math.min(free + 1, distance)
      if (this.isBlockedAt(this.collisionX + delta.x * next, this.collisionY + delta.y * next, collision, objectCollision, leaving)) break
      free = next
    }
    return free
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
   * Moves up to the distance in the current direction and stops before the first obstacle.
   * Steps of at most 1 px make sure that nothing is skipped. Returns what is in the way, if there is something.
   * An object can become solid where the player stands. It does not block until the player has left it.
   */
  private move(distance: number, collision: CollisionMap, objectCollision?: ObjectCollisionMap): Obstacle | null {
    const delta = directionDelta(this.direction)
    const leaving = this.overlappingObjects(objectCollision)
    for (let rest = distance; rest > 0; rest -= 1) {
      const step = Math.min(rest, 1)
      const obstacle = this.obstacleAhead(step, collision, objectCollision, leaving)
      if (obstacle) return obstacle
      this.pixelX += delta.x * step
      this.pixelY += delta.y * step
    }
    return null
  }

  private obstacleAhead(step: number, collision: CollisionMap, objectCollision?: ObjectCollisionMap, leaving?: readonly MapObject[]): Obstacle | null {
    const delta = directionDelta(this.direction)
    const nextX = this.pixelX + delta.x * step
    const nextY = this.pixelY + delta.y * step
    if (this.collidesAt(nextX, nextY, collision)) return 'terrain'
    return objectCollision?.getCollidingObjectForBox(
      nextX + this.boxOffsetX,
      nextY + this.boxOffsetY,
      nextX + this.boxOffsetX + this.collisionW - 1,
      nextY + this.boxOffsetY + this.collisionH - 1,
      this.tileW,
      this.tileH,
      leaving,
    ) ?? null
  }

  private overlappingObjects(objectCollision?: ObjectCollisionMap): MapObject[] | undefined {
    return objectCollision?.getCollidingObjectsForBox(
      this.collisionX,
      this.collisionY,
      this.collisionX + this.collisionW - 1,
      this.collisionY + this.collisionH - 1,
      this.tileW,
      this.tileH,
    )
  }

  /**
   * Until the first movement, the player shows an idle animation. After that, a standing player keeps the frame that was
   * shown last, so the pose and the direction do not change. Only a push frame is replaced.
   * Without a push animation for the direction, pushing looks like walking or standing.
   */
  updateAnimation(dt: number, moving: boolean, pushing = false): void {
    const push = pushing ? pushAnimation(this.sprite, this.direction) : null
    let nextState: ResolvedAnimation
    if (push) {
      nextState = push
    } else if (moving) {
      nextState = resolveAnimation(this.sprite, this.direction, true)
    } else if (this.isShowingPush) {
      const still = stillWalkAnimation(this.sprite, this.direction)
      nextState = still ?? resolveAnimation(this.sprite, this.direction, false)
      // Without a walk animation, the idle animation plays as before the first movement.
      this.hasWalked = still !== null
    } else if (this.hasWalked) {
      return
    } else {
      nextState = resolveAnimation(this.sprite, this.direction, false)
    }
    if (push || moving) this.hasWalked = true
    this.isShowingPush = push !== null

    if (nextState.name !== this.animState || nextState.mirrorX !== this.animMirrorX) {
      this.animState = nextState.name
      this.animMirrorX = nextState.mirrorX
      this.frameIndex = 0
      this.frameTimer = 0
    }

    if (nextState.isStill) {
      this.frameIndex = 0
      this.frameTimer = 0
      return
    }

    const frames = this.currentFrames()
    if (frames.length > 1) {
      const dur = (frames[this.frameIndex]?.duration ?? 100) / 1000
      this.frameTimer += dt
      if (this.frameTimer >= dur) {
        this.frameTimer -= dur
        this.frameIndex = (this.frameIndex + 1) % frames.length
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D, spriteImage: SpriteImage, cameraX: number, cameraY: number): void {
    this.drawAt(ctx, spriteImage, Math.round(this.pixelX - cameraX), Math.round(this.pixelY - cameraY))
  }

  drawAt(ctx: CanvasRenderingContext2D, spriteImage: SpriteImage, screenX: number, screenY: number): void {
    const shouldFlash = this.invincibleTimer > 0 && Math.floor(this.invincibleTimer / this.FLASH_INTERVAL) % 2 === 0
    if (shouldFlash) return

    const baseFrame = { width: this.sprite.baseFrameWidth, height: this.sprite.baseFrameHeight }
    const origin = { x: screenX, y: screenY }
    if (this.actionStep) {
      const idle = idlePose(this.sprite, this.direction)
      drawActionStep(ctx, this.actionStep, { images: { sprite: spriteImage, held: this.heldImages }, idle, baseFrame, origin })
      return
    }

    const frames = this.currentFrames()
    const frame = frames[Math.min(this.frameIndex, frames.length - 1)]
    if (frame) drawPlacedFrame(ctx, spriteImage, placeFrame(frame, this.animMirrorX), baseFrame, origin)
  }

  private collidesAt(px: number, py: number, collision: CollisionMap): boolean {
    // The last pixel of the box counts, so that a box of 16 px fits through a gap of 16 px at every position.
    const boxLeft = px + this.boxOffsetX
    const boxTop = py + this.boxOffsetY
    const boxRight = boxLeft + this.collisionW - 1
    const boxBottom = boxTop + this.collisionH - 1

    for (let tileY = Math.floor(boxTop / this.tileH); tileY <= Math.floor(boxBottom / this.tileH); tileY += 1) {
      for (let tileX = Math.floor(boxLeft / this.tileW); tileX <= Math.floor(boxRight / this.tileW); tileX += 1) {
        const hitbox = collision.isOutOfBounds(tileX, tileY) ? null : collision.getHitbox(tileX, tileY)
        if (!hitbox) continue
        const left = tileX * this.tileW + hitbox.offsetX
        const top = tileY * this.tileH + hitbox.offsetY
        if (boxLeft < left + hitbox.width && boxRight >= left && boxTop < top + hitbox.height && boxBottom >= top) return true
      }
    }
    return false
  }

  private currentFrames(): SpriteFrame[] {
    return animationFrames(this.sprite, this.animState)
  }
}
