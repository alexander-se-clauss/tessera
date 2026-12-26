import type { SpriteImage } from '../../model/actionDrawing'
import type { SpriteDefinition } from '../../model/sprite'
import type { Facing } from '../../model/spriteActions'
import type { CollisionBox, EnemyMovement, PlacedEnemy } from '../../model/types'
import { Actor } from './Actor'
import type { CollisionMap } from './CollisionMap'
import { directionDelta } from './directionDelta'
import { createMovement, type OwnMovement, type Random, type Walker } from './enemyMovement'
import type { ObjectCollisionMap } from './ObjectCollisionMap'
import type { LoadedMap } from './types'

/** An enemy type, ready for the game. */
export type EnemyKind = {
  sprite: SpriteDefinition
  image: SpriteImage
  collisionBox: CollisionBox
  /** In tiles per second. */
  moveSpeed: number
  movement: EnemyMovement
}

/** What an enemy cannot walk through. The border of the map is always one, too. */
export type EnemyObstacles = { collision: CollisionMap; objects: ObjectCollisionMap }

/** An enemy on the map that the player sees. It exists only in the preview and starts again with every visit. */
export class EnemyEntity extends Actor {
  readonly image: SpriteImage
  private readonly kind: EnemyKind
  private readonly start: { x: number; y: number }
  private readonly mapSize: { width: number; height: number }
  private readonly ownMovement: OwnMovement

  constructor({ x, y, facing }: PlacedEnemy, kind: EnemyKind, map: Pick<LoadedMap, 'width' | 'height' | 'tileWidth' | 'tileHeight'>, random: Random) {
    super({ sprite: kind.sprite, collisionBox: kind.collisionBox, tileW: map.tileWidth, tileH: map.tileHeight })
    this.kind = kind
    this.image = kind.image
    this.direction = facing
    this.start = { x: x * map.tileWidth, y: y * map.tileHeight }
    this.mapSize = { width: map.width * map.tileWidth, height: map.height * map.tileHeight }
    this.ownMovement = createMovement(kind.movement, facing, random)
    this.placeOnTile(x, y, map.tileWidth, map.tileHeight)
  }

  update(dt: number, obstacles: EnemyObstacles): void {
    this.updateAnimation(dt, this.ownMovement.update(dt, this.kind.moveSpeed, this.walker(obstacles)))
  }

  /** Whether the collision box covers a part of the cell. */
  covers(tileX: number, tileY: number): boolean {
    const { x, y, width, height } = this.collisionBox
    return x < (tileX + 1) * this.tileW && x + width > tileX * this.tileW && y < (tileY + 1) * this.tileH && y + height > tileY * this.tileH
  }

  private walker({ collision, objects }: EnemyObstacles): Walker {
    const tileSize = (direction: Facing) => (directionDelta(direction).x === 0 ? this.tileH : this.tileW)
    const room = (direction: Facing, tiles: number) => {
      const size = tileSize(direction)
      return this.freeDistance(direction, Math.min(tiles * size, this.distanceToBorder(direction)), collision, objects) / size
    }
    return {
      offset: () => ({ x: (this.collisionX - this.start.x) / this.tileW, y: (this.collisionY - this.start.y) / this.tileH }),
      room,
      walk: (direction, tiles) => {
        this.direction = direction
        const size = tileSize(direction)
        const from = { x: this.collisionX, y: this.collisionY }
        this.move(Math.min(tiles * size, this.distanceToBorder(direction)), collision, objects)
        return (Math.abs(this.collisionX - from.x) + Math.abs(this.collisionY - from.y)) / size
      },
    }
  }

  /** The player can walk over the border to the next map, but an enemy cannot. */
  private distanceToBorder(direction: Facing): number {
    const { x, y, width, height } = this.collisionBox
    const distance = { left: x, up: y, right: this.mapSize.width - x - width, down: this.mapSize.height - y - height }[direction]
    return Math.max(0, distance)
  }
}
