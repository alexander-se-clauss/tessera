import { type ActorImages, drawPlacedFrame, type SpriteImage } from '../../model/actionDrawing'
import type { SpriteDefinition } from '../../model/sprite'
import type { Facing, PlacedFrame } from '../../model/spriteActions'
import { dieFrames } from '../../model/spriteAnimation'
import type { CollisionBox, EnemyAttack, EnemyMovement, EnemyReturn, EnemySenses, PlacedEnemy } from '../../model/types'
import { Actor } from './Actor'
import { areTouching, directionAway, distanceToBorder, gapInLine } from './boxes'
import { hasClearView } from './clearView'
import type { CollisionMap } from './CollisionMap'
import { directionDelta } from './directionDelta'
import { type Attacker, EnemyAttacks, type OnAttackStep } from './EnemyAttacks'
import { EnemyBehavior, type Quarry } from './EnemyBehavior'
import type { Random, Walker } from './enemyMovement'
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
  /** Null if the enemy does not notice the player. */
  senses: EnemySenses | null
  attacks: EnemyAttack[]
}

/** "none": the hit has no effect. */
export type HitResult = 'damaged' | 'defeated' | 'none'

/** What an enemy cannot walk through. The border of the map is always one, too. */
export type EnemyObstacles = { collision: CollisionMap; objects: ObjectCollisionMap }

/** An enemy on the map that the player sees. It exists only in the preview and starts again with every visit. */
export class EnemyEntity extends Actor {
  readonly id: string
  /** Null also for an empty one. */
  readonly triggerId: string | null
  readonly image: SpriteImage
  readonly kind: EnemyKind
  /** The place that the own movement is measured from. */
  private start: { x: number; y: number }
  private readonly mapSize: { width: number; height: number }
  private readonly behavior: EnemyBehavior
  private readonly attacks: EnemyAttacks
  /** The direction of the frame that is shown. */
  private shownDirection: Facing
  private hitPoints: number
  /** The actor that stopped the enemy in the last update. The enemy can already be on its way back. */
  private walkedAgainst: Actor | null = null
  /** Set at the defeat. Without frames, the enemy disappears at once. */
  private death: { frames: PlacedFrame[]; elapsed: number } | null = null

  constructor({ id, x, y, facing, triggerId }: PlacedEnemy, kind: EnemyKind, map: Pick<LoadedMap, 'width' | 'height' | 'tileWidth' | 'tileHeight'>, random: Random, heldImages: ActorImages['held'] = new Map()) {
    super({ sprite: kind.sprite, collisionBox: kind.collisionBox, tileW: map.tileWidth, tileH: map.tileHeight, heldImages })
    this.id = id
    this.triggerId = triggerId || null
    this.kind = kind
    this.hitPoints = kind.hitPoints
    this.image = kind.image
    this.direction = facing
    this.start = { x: x * map.tileWidth, y: y * map.tileHeight }
    this.mapSize = { width: map.width * map.tileWidth, height: map.height * map.tileHeight }
    this.behavior = new EnemyBehavior({ movement: kind.movement, senses: kind.senses, moveSpeed: kind.moveSpeed, facing, random })
    this.attacks = new EnemyAttacks(kind.attacks, kind.sprite, { sprite: kind.image, held: heldImages })
    this.shownDirection = facing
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
    this.cancelAttack()
    this.death = { frames: dieFrames(this.sprite, this.direction), elapsed: 0 }
    return 'defeated'
  }

  /** Ends the pose and all further strikes. */
  cancelAttack(): void {
    this.attacks.cancel()
    this.actionStep = null
  }

  /** Whether both stand side by side, or the enemy walked against one of its blockers in the last update. */
  isTouching(actor: Actor): boolean {
    return !this.isDefeated && (areTouching(this.collisionBox, actor.collisionBox) || this.walkedAgainst === actor)
  }

  /** Forgets a contact of the last update. */
  endContact(): void {
    this.walkedAgainst = null
  }

  /** The range that counts at the moment, in tiles around the center of the collision box. Null without senses. */
  get currentRange(): number | null {
    const { senses } = this.kind
    return senses && (this.behavior.hasNoticedPlayer ? senses.giveUpRange : senses.range)
  }

  /** `onAttackStep` decides what a strike does. */
  update(dt: number, obstacles: EnemyObstacles, player: Actor, onAttackStep: OnAttackStep): void {
    this.endContact()
    if (this.death) {
      this.death.elapsed += dt * 1000
      return
    }
    const attacker = this.attacker(player)
    const rest = this.attacks.update(dt, attacker, onAttackStep)
    const isWalking = !this.attacks.isRunning && this.moveOrAttack(rest, obstacles, player, attacker)
    this.actionStep = this.attacks.step
    if (this.actionStep) return
    // A standing actor keeps its last frame, which can show another direction.
    if (!isWalking && this.hasWalked && this.direction !== this.shownDirection) this.showStanding(dt)
    else this.updateAnimation(dt, isWalking)
    this.shownDirection = this.direction
  }

  /** Returns whether the enemy walks. */
  private moveOrAttack(dt: number, obstacles: EnemyObstacles, player: Actor, attacker: Attacker): boolean {
    const isWalking = this.behavior.update(dt, this.walker(obstacles), this.quarry(player, obstacles))
    return !(this.behavior.hasNoticedPlayer && this.attacks.start(attacker)) && isWalking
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

  private quarry(player: Actor, obstacles: EnemyObstacles): Quarry {
    const centerOf = ({ x, y, width, height }: Actor['collisionBox']) => ({ x: x + width / 2, y: y + height / 2 })
    return {
      way: () => {
        const from = centerOf(this.collisionBox)
        const to = centerOf(player.collisionBox)
        return { x: (to.x - from.x) / this.tileW, y: (to.y - from.y) / this.tileH }
      },
      isTouching: () => areTouching(this.collisionBox, player.collisionBox),
      side: () => directionAway(player.collisionBox, this.collisionBox),
      isInClearView: () => hasClearView(centerOf(this.collisionBox), centerOf(player.collisionBox), obstacles, { tileWidth: this.tileW, tileHeight: this.tileH }),
    }
  }

  private attacker(player: Actor): Attacker {
    const side = () => directionAway(player.collisionBox, this.collisionBox)
    return {
      side,
      gap: () => {
        const gap = gapInLine(this.collisionBox, player.collisionBox)
        return gap === null ? null : gap / this.tileSize(side())
      },
      face: (direction) => { this.direction = direction },
    }
  }

  private tileSize(direction: Facing): number {
    return directionDelta(direction).x === 0 ? this.tileH : this.tileW
  }

  private walker({ collision, objects }: EnemyObstacles): Walker {
    const room = (direction: Facing, tiles: number) => {
      const size = this.tileSize(direction)
      return this.freeDistance(direction, Math.min(tiles * size, distanceToBorder(this.collisionBox, direction, this.mapSize)), collision, objects) / size
    }
    return {
      offset: () => ({ x: (this.collisionX - this.start.x) / this.tileW, y: (this.collisionY - this.start.y) / this.tileH }),
      room,
      face: (direction) => { this.direction = direction },
      settle: () => { this.start = { x: this.collisionX, y: this.collisionY } },
      walk: (direction, tiles) => {
        this.direction = direction
        const size = this.tileSize(direction)
        const from = { x: this.collisionX, y: this.collisionY }
        const obstacle = this.move(Math.min(tiles * size, distanceToBorder(this.collisionBox, direction, this.mapSize)), collision, objects)
        if (obstacle instanceof Actor) this.walkedAgainst = obstacle
        return (Math.abs(this.collisionX - from.x) + Math.abs(this.collisionY - from.y)) / size
      },
    }
  }
}
