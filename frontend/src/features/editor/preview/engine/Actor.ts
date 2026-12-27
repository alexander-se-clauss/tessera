import { type ActorImages, drawActionStep, drawPlacedFrame, type SpriteImage } from '../../model/actionDrawing'
import type { SpriteDefinition, SpriteFrame } from '../../model/sprite'
import type { Facing, ResolvedVisualStep } from '../../model/spriteActions'
import { animationFrames, idlePose, placeFrame, type ResolvedAnimation, resolveAnimation, stillWalkAnimation } from '../../model/spriteAnimation'
import type { CollisionBox, MapObject } from '../../model/types'
import { areOverlapping, distanceToBorder } from './boxes'
import type { CollisionMap } from './CollisionMap'
import { directionDelta } from './directionDelta'
import { SHIFT } from './hurtReaction'
import type { ObjectCollisionMap } from './ObjectCollisionMap'

/** What stops an actor: a solid object, another actor, or a cell of the collision layer or a tile with a hitbox. */
export type Obstacle = MapObject | Actor | 'terrain'

type ActorOptions = {
  sprite: SpriteDefinition
  /** For hits, touches and other actors. */
  collisionBox: CollisionBox
  /** For terrain, solid objects and the border of the map. Default: the collision box. */
  walkingArea?: CollisionBox
  tileW: number
  tileH: number
  heldImages?: ActorImages['held']
}

/** Something with a sprite that walks on the map by pixels. The caller decides where it goes. */
export class Actor {
  pixelX = 0
  pixelY = 0
  direction: Facing = 'down'
  /** The step of a running action. It replaces the walk or idle animation. */
  actionStep: ResolvedVisualStep | null = null
  /** The actors that this one cannot walk through. One that it already overlaps does not block until both are apart. */
  blockers: readonly Actor[] = []

  protected readonly sprite: SpriteDefinition
  protected readonly tileW: number
  protected readonly tileH: number
  protected hasWalked = false

  /** The rest of the way in pixels. */
  private shift: { direction: Facing; rest: number } | null = null
  private animState = 'idle'
  private animMirror: Pick<ResolvedAnimation, 'mirrorX' | 'mirrorY'> = { mirrorX: false }
  private frameIndex = 0
  private frameTimer = 0

  private readonly collisionW: number
  private readonly collisionH: number
  private readonly boxOffsetX: number
  private readonly boxOffsetY: number
  private readonly area: CollisionBox
  private readonly heldImages: ActorImages['held']

  constructor({ sprite, collisionBox, walkingArea = collisionBox, tileW, tileH, heldImages = new Map() }: ActorOptions) {
    this.sprite = sprite
    this.tileW = tileW
    this.tileH = tileH
    this.collisionW = collisionBox.width
    this.collisionH = collisionBox.height
    this.boxOffsetX = collisionBox.offsetX
    this.boxOffsetY = collisionBox.offsetY
    this.area = walkingArea
    this.heldImages = heldImages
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

  /** The walking area on the map. Its upper left corner is the position of the actor. */
  get walkingArea(): { x: number; y: number; width: number; height: number } {
    return { x: this.pixelX + this.area.offsetX, y: this.pixelY + this.area.offsetY, width: this.area.width, height: this.area.height }
  }

  /** The cell with the center of the walking area. */
  get tileX(): number {
    return Math.floor((this.walkingArea.x + this.area.width / 2) / this.tileW)
  }

  get tileY(): number {
    return Math.floor((this.walkingArea.y + this.area.height / 2) / this.tileH)
  }

  /** Moves the upper left corner of the walking area there. */
  setPosition(x: number, y: number): void {
    const origin = this.originAt(x, y)
    this.pixelX = origin.x
    this.pixelY = origin.y
  }

  /** The upper left corner of the sprite for a position of the actor. */
  originAt(x: number, y: number): { x: number; y: number } {
    return { x: x - this.area.offsetX, y: y - this.area.offsetY }
  }

  /** The collision box for a position of the actor. */
  collisionBoxAt(x: number, y: number): { x: number; y: number; width: number; height: number } {
    const origin = this.originAt(x, y)
    return { x: origin.x + this.boxOffsetX, y: origin.y + this.boxOffsetY, width: this.collisionW, height: this.collisionH }
  }

  clampWithin(mapPixelW: number, mapPixelH: number): void {
    const { x, y, width, height } = this.walkingArea
    this.setPosition(Math.max(0, Math.min(x, mapPixelW - width)), Math.max(0, Math.min(y, mapPixelH - height)))
  }

  /** Whether the walking area would overlap a solid tile or object at the position. */
  isBlockedAt(x: number, y: number, collision: CollisionMap, objectCollision: ObjectCollisionMap, ignored?: readonly MapObject[]): boolean {
    if (this.collidesAt(x, y, collision)) return true
    const { width, height } = this.area
    return objectCollision.getCollidingObjectForBox(x, y, x + width - 1, y + height - 1, this.tileW, this.tileH, ignored) !== null
  }

  /** Whether the actor is being pushed back. */
  get isShifted(): boolean {
    return this.shift !== null
  }

  startShift(direction: Facing): void {
    this.shift = { direction, rest: SHIFT.distance * this.tileSize(direction) }
  }

  endShift(): void {
    this.shift = null
  }

  /** Keeps the facing. The shift ends at the first obstacle and at the border of the map. */
  updateShift(dt: number, mapSize: { width: number; height: number }, collision: CollisionMap, objectCollision: ObjectCollisionMap): void {
    if (!this.shift) return
    const { direction, rest } = this.shift
    const wanted = Math.min(rest, (SHIFT.distance / SHIFT.duration) * this.tileSize(direction) * dt)
    const free = this.freeDistance(direction, Math.min(wanted, distanceToBorder(this.walkingArea, direction, mapSize)), collision, objectCollision)
    const delta = directionDelta(direction)
    this.pixelX += delta.x * free
    this.pixelY += delta.y * free
    this.shift = free < wanted || rest - free <= 1e-6 ? null : { direction, rest: rest - free }
  }

  protected tileSize(direction: Facing): number {
    return directionDelta(direction).x === 0 ? this.tileH : this.tileW
  }

  /**
   * How many of the pixels the actor can move from its position before something solid is in the way.
   * As in normal movement, an object that the actor already overlaps does not block.
   */
  freeDistance(direction: Facing, distance: number, collision: CollisionMap, objectCollision: ObjectCollisionMap): number {
    const delta = directionDelta(direction)
    const leaving = this.overlappingObjects(objectCollision)
    const blockers = this.blockers.filter((blocker) => !areOverlapping(this.collisionBox, blocker.collisionBox))
    const area = this.walkingArea
    let free = 0
    while (free < distance) {
      const next = Math.min(free + 1, distance)
      if (this.isBlockedAt(area.x + delta.x * next, area.y + delta.y * next, collision, objectCollision, leaving)) break
      const box = { ...this.collisionBox, x: this.collisionX + delta.x * next, y: this.collisionY + delta.y * next }
      if (blockers.some((blocker) => areOverlapping(box, blocker.collisionBox))) break
      free = next
    }
    return free
  }

  /**
   * Moves up to the distance in the current direction and stops before the first obstacle.
   * Steps of at most 1 px make sure that nothing is skipped. Returns what is in the way, if there is something.
   * An object can become solid where the actor stands. It does not block until the actor has left it.
   */
  move(distance: number, collision: CollisionMap, objectCollision?: ObjectCollisionMap): Obstacle | null {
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

  protected obstacleAhead(step: number, collision: CollisionMap, objectCollision?: ObjectCollisionMap, leaving?: readonly MapObject[]): Obstacle | null {
    const delta = directionDelta(this.direction)
    const { x, y, width, height } = this.walkingArea
    const nextX = x + delta.x * step
    const nextY = y + delta.y * step
    if (this.collidesAt(nextX, nextY, collision)) return 'terrain'
    const object = objectCollision?.getCollidingObjectForBox(
      nextX,
      nextY,
      nextX + width - 1,
      nextY + height - 1,
      this.tileW,
      this.tileH,
      leaving,
    )
    if (object) return object
    const box = this.collisionBoxAt(nextX, nextY)
    return this.blockers.find((blocker) => areOverlapping(box, blocker.collisionBox) && !areOverlapping(this.collisionBox, blocker.collisionBox)) ?? null
  }

  protected overlappingObjects(objectCollision?: ObjectCollisionMap): MapObject[] | undefined {
    const { x, y, width, height } = this.walkingArea
    return objectCollision?.getCollidingObjectsForBox(
      x,
      y,
      x + width - 1,
      y + height - 1,
      this.tileW,
      this.tileH,
    )
  }

  /**
   * Until the first movement, the actor shows an idle animation. After that, a standing actor keeps the frame that was
   * shown last, so the pose and the direction do not change.
   */
  updateAnimation(dt: number, moving: boolean): void {
    if (!moving && this.hasWalked) return
    if (moving) this.hasWalked = true
    this.playAnimation(dt, resolveAnimation(this.sprite, this.direction, moving))
  }

  /** Replaces the frame that was shown last by the one of an actor that stands in the current direction. */
  protected showStanding(dt: number): void {
    const still = stillWalkAnimation(this.sprite, this.direction)
    // Without a walk animation, the idle animation plays as before the first movement.
    this.hasWalked = still !== null
    this.playAnimation(dt, still ?? resolveAnimation(this.sprite, this.direction, false))
  }

  /** Continues the animation, or starts it with the first frame if another one was shown. */
  protected playAnimation(dt: number, animation: ResolvedAnimation): void {
    const { name, mirrorX, mirrorY } = animation
    if (name !== this.animState || mirrorX !== this.animMirror.mirrorX || mirrorY !== this.animMirror.mirrorY) {
      this.animState = name
      this.animMirror = { mirrorX, mirrorY }
      this.frameIndex = 0
      this.frameTimer = 0
    }

    if (animation.isStill) {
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
    const baseFrame = { width: this.sprite.baseFrameWidth, height: this.sprite.baseFrameHeight }
    const origin = { x: screenX, y: screenY }
    if (this.actionStep) {
      const idle = idlePose(this.sprite, this.direction)
      drawActionStep(ctx, this.actionStep, { images: { sprite: spriteImage, held: this.heldImages }, idle, baseFrame, origin })
      return
    }

    const frames = this.currentFrames()
    const frame = frames[Math.min(this.frameIndex, frames.length - 1)]
    if (frame) drawPlacedFrame(ctx, spriteImage, placeFrame(frame, this.animMirror), baseFrame, origin)
  }

  private collidesAt(boxLeft: number, boxTop: number, collision: CollisionMap): boolean {
    // The last pixel of the area counts, so that an area of 16 px fits through a gap of 16 px at every position.
    const boxRight = boxLeft + this.area.width - 1
    const boxBottom = boxTop + this.area.height - 1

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
