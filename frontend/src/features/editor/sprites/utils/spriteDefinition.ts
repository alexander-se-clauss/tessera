import { spriteCategory } from '../../model/sprite'
import type { SpriteAction } from '../../model/spriteActions'
import type { Tileset } from '../../model/types'
import type { SpriteCategory, SpriteDefinition, SpriteState } from '../types/sprite'

export type SpriteDraft = Pick<SpriteDefinition, 'states' | 'actions' | 'blockedColors' | 'baseFrameWidth' | 'baseFrameHeight'> & { category: SpriteCategory }

export function makeInitialStates(category: SpriteCategory = 'character'): SpriteState[] {
  if (category === 'effect') return [{ id: crypto.randomUUID(), name: 'effect', tag: 'custom', frames: [] }]
  return [{ id: crypto.randomUUID(), name: 'idle', tag: 'idle', frames: [] }]
}

/** Metadata as the sprite dialog edits it: always at least one state, and only valid blocked colors. */
export function readSpriteDraft(tileset: Tileset): SpriteDraft {
  const metadata = (tileset.metadata ?? {}) as Record<string, unknown>
  const category = spriteCategory(tileset)
  return {
    category,
    states: Array.isArray(metadata.states) && metadata.states.length > 0
      ? metadata.states as SpriteState[]
      : makeInitialStates(category),
    actions: Array.isArray(metadata.actions) ? metadata.actions as SpriteAction[] : [],
    blockedColors: Array.isArray(metadata.blockedColors)
      ? metadata.blockedColors.filter((value): value is string => typeof value === 'string')
      : [],
    baseFrameWidth: Number(metadata.baseFrameWidth ?? tileset.tileWidth ?? 16),
    baseFrameHeight: Number(metadata.baseFrameHeight ?? tileset.tileHeight ?? 16),
  }
}
