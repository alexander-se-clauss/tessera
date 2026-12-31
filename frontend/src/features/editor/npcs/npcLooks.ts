import { placedFrameSource, toSpriteOptions } from '../components/actor-settings/spriteOptions'
import type { SpriteFrameSource, SpriteOption } from '../components/actor-settings/types'
import { FACINGS, type Facing } from '../model/spriteActions'
import { idlePose } from '../model/spriteAnimation'
import type { Tileset } from '../model/types'

/** What the editor needs to show the NPCs of a sprite. */
export type NpcLook = SpriteOption & {
  /** Null if the sprite has no frames. */
  frames: Record<Facing, SpriteFrameSource | null>
}

/** The looks by the ID of the sprite, in the order of the sprites. */
export function npcLooks(sprites: Tileset[]): ReadonlyMap<number, NpcLook> {
  const options = toSpriteOptions(sprites)
  const definitions = options.map(({ sprite }) => sprite)
  return new Map(options.map((option) => {
    const frames = Object.fromEntries(FACINGS.map((facing) => {
      const placed = idlePose(option.sprite, facing)
      return [facing, placed ? placedFrameSource(option.sprite, placed, definitions) : null]
    })) as NpcLook['frames']
    return [option.id, { ...option, frames }]
  }))
}
