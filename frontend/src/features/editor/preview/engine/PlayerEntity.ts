import { getSpriteFrameSourceRect, type SpriteDefinition, type SpriteFrame, type SpriteState } from '../../model/sprite'
import type { MapObject, PlayerConfig } from '../../model/types'
import type { CollisionMap } from './CollisionMap'
import { directionDelta } from './directionDelta'
import type { InputHandler } from './InputHandler'
import type { ObjectCollisionMap } from './ObjectCollisionMap'

export type Direction = 'up' | 'down' | 'left' | 'right'
export type BorderCrossing = 'east' | 'west' | 'north' | 'south'

type ResolvedAnimationState = {
  name: string
  mirrorX: boolean
  /** The walk animation replaces a missing idle animation, so only its first frame is shown. */
  isStill?: boolean
}

export class PlayerEntity {
  pixelX = 0
  pixelY = 0
  direction: Direction = 'down'
  invincibleTimer = 0
  readonly INVINCIBLE_DURATION = 0.8
  readonly FLASH_INTERVAL = 0.1

  private animState = 'idle'
  private animMirrorX = false
  private frameIndex = 0
  private frameTimer = 0
  private hasWalked = false

  private readonly tileW: number
  private readonly tileH: number
  private readonly moveSpeed: number
  private readonly collisionW: number
  private readonly collisionH: number
  private readonly boxOffsetX: number
  private readonly boxOffsetY: number
  private readonly mirrorLeftToRight: boolean
  private readonly mirrorRightToLeft: boolean
  private readonly sprite: SpriteDefinition

  constructor(
    spawnTileX: number,
    spawnTileY: number,
    tileW: number,
    tileH: number,
    playerConfig: PlayerConfig,
    sprite: SpriteDefinition,
  ) {
    this.tileW = tileW
    this.tileH = tileH
    this.moveSpeed = playerConfig.moveSpeed
    this.collisionW = playerConfig.collisionBox.width
    this.collisionH = playerConfig.collisionBox.height
    this.sprite = sprite
    this.boxOffsetX = playerConfig.collisionBox.offsetX
    this.boxOffsetY = playerConfig.collisionBox.offsetY
    this.mirrorLeftToRight = playerConfig.mirrorMovements?.leftToRight ?? false
    this.mirrorRightToLeft = playerConfig.mirrorMovements?.rightToLeft ?? false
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
  isBlockedAt(x: number, y: number, collision: CollisionMap, objectCollision: ObjectCollisionMap): boolean {
    if (this.collidesAt(x - this.boxOffsetX, y - this.boxOffsetY, collision)) return true
    return objectCollision.getCollidingObjectForBox(x, y, x + this.collisionW - 1, y + this.collisionH - 1, this.tileW, this.tileH) !== null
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

    if (moving) {
      // The speed is in tiles per second, and tiles are not always square.
      const tileSize = left || right ? this.tileW : this.tileH
      const blockedObject = this.move(this.moveSpeed * tileSize * dt, collision, objectCollision)
      if (blockedObject) onBlockedObject?.(blockedObject, this.direction)
    }

    this.updateAnimation(dt, moving)
  }

  /**
   * Moves up to the distance in the current direction and stops before the first obstacle.
   * Steps of at most 1 px make sure that nothing is skipped. Returns the object in the way, if there is one.
   * An object can become solid where the player stands. It does not block until the player has left it.
   */
  private move(distance: number, collision: CollisionMap, objectCollision?: ObjectCollisionMap): MapObject | null {
    const delta = directionDelta(this.direction)
    const leaving = objectCollision?.getCollidingObjectsForBox(
      this.collisionX,
      this.collisionY,
      this.collisionX + this.collisionW - 1,
      this.collisionY + this.collisionH - 1,
      this.tileW,
      this.tileH,
    )
    for (let rest = distance; rest > 0; rest -= 1) {
      const step = Math.min(rest, 1)
      const nextX = this.pixelX + delta.x * step
      const nextY = this.pixelY + delta.y * step
      if (this.collidesAt(nextX, nextY, collision)) return null

      const blockedObject = objectCollision?.getCollidingObjectForBox(
        nextX + this.boxOffsetX,
        nextY + this.boxOffsetY,
        nextX + this.boxOffsetX + this.collisionW - 1,
        nextY + this.boxOffsetY + this.collisionH - 1,
        this.tileW,
        this.tileH,
        leaving,
      )
      if (blockedObject) return blockedObject

      this.pixelX = nextX
      this.pixelY = nextY
    }
    return null
  }

  /**
   * Until the first movement, the player shows an idle animation. After that, a standing player keeps the frame that was
   * shown last, so the pose and the direction do not change.
   */
  updateAnimation(dt: number, moving: boolean): void {
    if (moving) this.hasWalked = true
    else if (this.hasWalked) return

    const nextState = this.resolveAnimationState(moving)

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

  draw(ctx: CanvasRenderingContext2D, spriteImage: HTMLCanvasElement | HTMLImageElement, cameraX: number, cameraY: number): void {
    this.drawAt(ctx, spriteImage, Math.round(this.pixelX - cameraX), Math.round(this.pixelY - cameraY))
  }

  drawAt(ctx: CanvasRenderingContext2D, spriteImage: HTMLCanvasElement | HTMLImageElement, screenX: number, screenY: number): void {
    const shouldFlash = this.invincibleTimer > 0 && Math.floor(this.invincibleTimer / this.FLASH_INTERVAL) % 2 === 0
    if (shouldFlash) return

    const frames = this.currentFrames()
    const frame = frames[Math.min(this.frameIndex, frames.length - 1)]
    if (!frame) return

    const src = getSpriteFrameSourceRect(frame, this.sprite.baseFrameWidth, this.sprite.baseFrameHeight)

    ctx.imageSmoothingEnabled = false
    if (this.animMirrorX) {
      ctx.save()
      ctx.translate(screenX + src.width, screenY)
      ctx.scale(-1, 1)
      ctx.drawImage(spriteImage, src.x, src.y, src.width, src.height, 0, 0, src.width, src.height)
      ctx.restore()
    } else {
      ctx.drawImage(spriteImage, src.x, src.y, src.width, src.height, screenX, screenY, src.width, src.height)
    }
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

  private findState(name: string): SpriteState | undefined {
    const normalizedName = normalizeStateName(name)
    return this.sprite.states.find((s) => normalizeStateName(s.name) === normalizedName)
  }

  private findDirectionalState(baseName: string, direction: Direction): SpriteState | undefined {
    const exactName = `${baseName}_${direction}`
    const exact = this.findState(exactName)
    if (exact) return exact

    const normalizedBase = normalizeStateName(baseName)
    const normalizedDirection = normalizeStateName(direction)

    const namedMatch = this.sprite.states.find((state) => {
      const normalizedName = normalizeStateName(state.name)
      return (
        normalizedName === `${normalizedBase}_${normalizedDirection}` ||
        normalizedName === `${normalizedDirection}_${normalizedBase}` ||
        normalizedName.includes(`${normalizedBase}_${normalizedDirection}`) ||
        normalizedName.includes(`${normalizedDirection}_${normalizedBase}`)
      )
    })
    if (namedMatch) return namedMatch

    return this.sprite.states.find((state) => {
      const normalizedName = normalizeStateName(state.name)
      return state.tag === baseName && (
        normalizedName === normalizedDirection ||
        normalizedName === `${normalizedDirection}_${normalizedBase}` ||
        normalizedName === `${normalizedBase}_${normalizedDirection}` ||
        normalizedName.startsWith(`${normalizedDirection}_`) ||
        normalizedName.endsWith(`_${normalizedDirection}`)
      )
    })
  }

  private resolveAnimationState(moving: boolean): ResolvedAnimationState {
    const walkState = this.resolveDirectionalState('walk', this.direction)
    const idleState = this.resolveDirectionalState('idle', this.direction)

    if (moving) {
      return walkState ?? { name: 'idle', mirrorX: false }
    }

    if (idleState) return idleState
    const plainIdle = this.findState('idle')
    if (plainIdle && plainIdle.frames.length > 0) return { name: plainIdle.name, mirrorX: false }
    if (walkState) return { ...walkState, isStill: true }
    return { name: 'idle', mirrorX: false }
  }

  private resolveDirectionalState(baseName: string, direction: Direction): ResolvedAnimationState | null {
    const state = this.findDirectionalState(baseName, direction)
    if (state) return { name: state.name, mirrorX: false }

    if (direction === 'right' && this.mirrorLeftToRight) {
      const mirroredState = this.findDirectionalState(baseName, 'left')
      if (mirroredState) return { name: mirroredState.name, mirrorX: true }
    }

    if (direction === 'left' && this.mirrorRightToLeft) {
      const mirroredState = this.findDirectionalState(baseName, 'right')
      if (mirroredState) return { name: mirroredState.name, mirrorX: true }
    }

    return null
  }

  private currentFrames(): SpriteFrame[] {
    const state =
      this.findState(this.animState) ??
      this.sprite.states.find((s) => s.tag === 'idle') ??
      this.sprite.states[0]
    return state?.frames ?? []
  }
}

function normalizeStateName(name: string): string {
  return name.trim().toLowerCase().replace(/[\s-]+/g, '_')
}
