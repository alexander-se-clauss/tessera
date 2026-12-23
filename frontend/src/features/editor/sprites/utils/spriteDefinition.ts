import type { Tileset } from '../../model/types'
import type { SpriteDefinition, SpriteState } from '../types/sprite'

/** Sprites are stored as tilesets with their states in `metadata`. Does not check the types of the metadata. */
export function tilesetToSpriteDefinition(tileset: Tileset): SpriteDefinition {
  const meta = tileset.metadata as {
    states?: SpriteDefinition['states']
    blockedColors?: string[]
    baseFrameWidth?: number
    baseFrameHeight?: number
  }

  return {
    id: String(tileset.id),
    projectId: String(tileset.projectId),
    name: tileset.name,
    imageUrl: tileset.imageUrl,
    blockedColors: meta.blockedColors ?? [],
    baseFrameWidth: meta.baseFrameWidth ?? tileset.tileWidth,
    baseFrameHeight: meta.baseFrameHeight ?? tileset.tileHeight,
    columns: tileset.columns,
    rows: tileset.rows,
    states: meta.states ?? [],
    createdAt: tileset.createdAt,
    updatedAt: tileset.updatedAt,
  }
}

export type SpriteDraft = Pick<SpriteDefinition, 'states' | 'blockedColors' | 'baseFrameWidth' | 'baseFrameHeight'>

export function makeInitialStates(): SpriteState[] {
  return [{ id: crypto.randomUUID(), name: 'idle', tag: 'idle', frames: [] }]
}

/** Metadata as the sprite dialog edits it: always at least one state, and only valid blocked colors. */
export function readSpriteDraft(tileset: Tileset): SpriteDraft {
  const metadata = (tileset.metadata ?? {}) as Record<string, unknown>
  return {
    states: Array.isArray(metadata.states) && metadata.states.length > 0
      ? metadata.states as SpriteState[]
      : makeInitialStates(),
    blockedColors: Array.isArray(metadata.blockedColors)
      ? metadata.blockedColors.filter((value): value is string => typeof value === 'string')
      : [],
    baseFrameWidth: Number(metadata.baseFrameWidth ?? tileset.tileWidth ?? 16),
    baseFrameHeight: Number(metadata.baseFrameHeight ?? tileset.tileHeight ?? 16),
  }
}
