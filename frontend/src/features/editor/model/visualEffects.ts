import type { SpriteDefinition } from './sprite'
import type { PlacedFrame, Size } from './spriteActions'
import type { Tileset } from './types'
import { baseFrameOf, placeFrame, stateArt } from './spriteAnimation'

/** Shows a state of a sprite of the project once at a place in the world, without an actor. */
export type VisualEffect = {
  spriteId: number
  stateId: string
  /** Moves the base frame from the place where the effect happens. Whole pixels, can be negative. */
  offsetX: number
  offsetY: number
}

/** The largest offset in each direction. */
export const MAX_EFFECT_OFFSET = 512

/** The frames of exactly this state, or none if it is missing, empty or a broken link. Another state would show wrong art. */
export function effectFrames({ states, ...sprite }: Pick<SpriteDefinition, 'states' | 'baseFrameWidth' | 'baseFrameHeight'>, stateId: string): PlacedFrame[] {
  const state = states.find(({ id }) => id === stateId)
  const art = state && stateArt(states, state)
  return art ? art.source.frames.map((frame) => placeFrame(frame, art, baseFrameOf(sprite))) : []
}

const COPY_SUFFIX = ' effect'
const MAX_NAME_LENGTH = 120

/** An effect sprite with the same sheet and states, for an effect that still uses a character sprite. Actions belong to characters. */
export function effectCopy({ name, imageUrl, tileWidth, tileHeight, columns, rows, margin, spacing, metadata }: Tileset) {
  const shared: Record<string, unknown> = { ...metadata, category: 'effect' }
  delete shared.actions
  return {
    name: name.slice(0, MAX_NAME_LENGTH - COPY_SUFFIX.length) + COPY_SUFFIX, imageUrl, assetType: 'character' as const,
    tileWidth, tileHeight, columns, rows, margin, spacing, metadata: shared,
  }
}

/** Where the base frame of an effect is without its offset, so that it is in the middle of something with these bounds. */
export function effectOrigin(bounds: Size & { x: number; y: number }, { baseFrameWidth, baseFrameHeight }: Pick<SpriteDefinition, 'baseFrameWidth' | 'baseFrameHeight'>) {
  return { x: bounds.x + Math.round((bounds.width - baseFrameWidth) / 2), y: bounds.y + Math.round((bounds.height - baseFrameHeight) / 2) }
}
