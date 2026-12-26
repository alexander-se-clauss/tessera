import { drawPlacedFrame, type SpriteImage } from '../../model/actionDrawing'
import type { SpriteDefinition } from '../../model/sprite'
import type { Facing, PlacedFrame } from '../../model/spriteActions'
import { dieFrames } from '../../model/spriteAnimation'
import type { CollisionBox, EnemyMovement, EnemyReturn, PlacedEnemy } from '../../model/types'
import { Actor } from './Actor'
import { areTouching, distanceToBorder } from './boxes'
import type { CollisionMap } from './CollisionMap'
import { directionDelta } from './directionDelta'
import { createMovement, type OwnMovement, type Random, type Walker } from './enemyMovement'
import type { ObjectCollisionMap } from './ObjectCollisionMap'
import type { ActionContact } from './Strike'
import type { LoadedMap } from './types'

/** An enemy type, ready for the game. */
export type EnemyKind = {
  sprite: SpriteDefinition
  image: SpriteImage
  collisionBox: CollisionBox
  /** In tiles per second. */
  moveSpeed: number
  movement: EnemyMovement
  /** Half hearts that the player loses. 0 if the enemy only blocks. */
  touchDamage: number
  hitPoints: number
  /** Contact tags that do not hurt the enemy. */
  immuneTags: string[]
  returns: EnemyReturn
}

/** "none": the hit has no effect. */
export type HitResult = 'damaged' | 'defeated' | 'none'

/** What an enemy cannot walk through. The border of the map is always one, too. */
export type EnemyObstacles = { collision: CollisionMap; objects: ObjectCollisionMap }

/** An enemy on the map that the player sees. It exists only in the preview and starts again with every visit. */
export class EnemyEntity extends Actor {
  readonly id: string
  readonly image: SpriteImage
  readonly kind: EnemyKind
  private readonly start: { x: number; y: number }
  private readonly mapSize: { width: number; height: number }
  private readonly ownMovement: OwnMovement
  private hitPoints: number
  /** The actor that stopped the enemy in the last update. The enemy can already be on its way back. */
  private walkedAgainst: Actor | null = null
  /** Set at the defeat. Without frames, the enemy disappears at once. */
  private death: { frames: PlacedFrame[]; elapsed: number } | null = null

  constructor({ id, x, y, facing }: PlacedEnemy, kind: EnemyKind, map: Pick<LoadedMap, 'width' | 'height' | 'tileWidth' | 'tileHeight'>, random: Random) {
    super({ sprite: kind.sprite, collisionBox: kind.collisionBox, tileW: map.tileWidth, tileH: map.tileHeight })
    this.id = id
    this.kind = kind
    this.hitPoints = kind.hitPoints
    this.image = kind.image
    this.direction = facing
    this.start = { x: x * map.tileWidth, y: y * map.tileHeight }
    this.mapSize = { width: map.width * map.tileWidth, height: map.height * map.tileHeight }
    this.ownMovement = createMovement(kind.movement, facing, random)
    this.placeOnTile(x, y, map.tileWidth, map.tileHeight)
  }

  /** A defeated enemy neither moves nor blocks nor hurts. */
  get isDefeated(): boolean {
    return this.death !== null
  }

  /** Whether a defeated enemy has shown its last frame. */
  get isGone(): boolean {
    return this.death !== null && this.dyingFrame() === null
  }

  takeHit({ contactTag, damage }: Pick<ActionContact, 'contactTag' | 'damage'>): HitResult {
    if (this.isDefeated || damage <= 0 || this.kind.immuneTags.includes(contactTag)) return 'none'
    this.hitPoints -= damage
    if (this.hitPoints > 0) return 'damaged'
    this.death = { frames: dieFrames(this.sprite, this.direction), elapsed: 0 }
    return 'defeated'
  }

  /** Whether both stand side by side, or the enemy walked against one of its blockers in the last update. */
  isTouching(actor: Actor): boolean {
    return !this.isDefeated && (areTouching(this.collisionBox, actor.collisionBox) || this.walkedAgainst === actor)
  }

  /** Forgets a contact of the last update. */
  endContact(): void {
    this.walkedAgainst = null
  }

  update(dt: number, obstacles: EnemyObstacles): void {
    this.endContact()
    if (this.death) {
      this.death.elapsed += dt * 1000
      return
    }
    this.updateAnimation(dt, this.ownMovement.update(dt, this.kind.moveSpeed, this.walker(obstacles)))
  }

  /** Whether the collision box covers a part of the cell. */
  covers(tileX: number, tileY: number): boolean {
    const { x, y, width, height } = this.collisionBox
    return x < (tileX + 1) * this.tileW && x + width > tileX * this.tileW && y < (tileY + 1) * this.tileH && y + height > tileY * this.tileH
  }

  override drawAt(ctx: CanvasRenderingContext2D, spriteImage: SpriteImage, screenX: number, screenY: number): void {
    if (!this.death) {
      super.drawAt(ctx, spriteImage, screenX, screenY)
      return
    }
    const frame = this.dyingFrame()
    if (frame) drawPlacedFrame(ctx, spriteImage, frame, { width: this.sprite.baseFrameWidth, height: this.sprite.baseFrameHeight }, { x: screenX, y: screenY })
  }

  /** The state is played once. */
  private dyingFrame(): PlacedFrame | null {
    let rest = this.death?.elapsed ?? 0
    for (const placed of this.death?.frames ?? []) {
      rest -= placed.frame.duration
      if (rest < 0) return placed
    }
    return null
  }

  private walker({ collision, objects }: EnemyObstacles): Walker {
    const tileSize = (direction: Facing) => (directionDelta(direction).x === 0 ? this.tileH : this.tileW)
    const room = (direction: Facing, tiles: number) => {
      const size = tileSize(direction)
      return this.freeDistance(direction, Math.min(tiles * size, distanceToBorder(this.collisionBox, direction, this.mapSize)), collision, objects) / size
    }
    return {
      offset: () => ({ x: (this.collisionX - this.start.x) / this.tileW, y: (this.collisionY - this.start.y) / this.tileH }),
      room,
      walk: (direction, tiles) => {
        this.direction = direction
        const size = tileSize(direction)
        const from = { x: this.collisionX, y: this.collisionY }
        const obstacle = this.move(Math.min(tiles * size, distanceToBorder(this.collisionBox, direction, this.mapSize)), collision, objects)
        if (obstacle instanceof Actor) this.walkedAgainst = obstacle
        return (Math.abs(this.collisionX - from.x) + Math.abs(this.collisionY - from.y)) / size
      },
    }
  }
}
