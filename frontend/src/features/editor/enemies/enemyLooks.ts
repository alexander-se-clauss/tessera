import { resolveFrameSource } from '../components/actor-settings/spriteOptions'
import type { SpriteFrameSource } from '../components/actor-settings/types'
import { completeEnemyConfig } from '../model/enemies'
import { tilesetToSpriteDefinition } from '../model/sprite'
import { FACINGS, type Facing } from '../model/spriteActions'
import { standingFrame } from '../model/spriteAnimation'
import type { CollisionBox, EnemySenses, EnemyType, Tileset } from '../model/types'

/** What the editor needs to draw the enemies of a type. */
export type EnemyLook = {
  name: string
  collisionBox: CollisionBox
  senses: EnemySenses | null
  /** Null if the sprite is missing or has no frames. */
  frames: Record<Facing, SpriteFrameSource | null>
}

/** The looks by the ID of the enemy type. */
export function enemyLooks(enemyTypes: EnemyType[], sprites: Tileset[]): ReadonlyMap<string, EnemyLook> {
  return new Map(enemyTypes.map(({ id, name, spriteId, config }) => {
    const tileset = sprites.find((sprite) => sprite.id === spriteId)
    const sprite = tileset ? tilesetToSpriteDefinition(tileset) : null
    const frames = Object.fromEntries(FACINGS.map((facing) => {
      const placed = sprite && standingFrame(sprite, facing)
      return [facing, placed ? resolveFrameSource(sprite, { ...placed.frame, flip: placed.mirrorX }) : null]
    })) as EnemyLook['frames']
    const { collisionBox, senses } = completeEnemyConfig(config)
    return [id, { name, collisionBox, senses, frames }]
  }))
}
