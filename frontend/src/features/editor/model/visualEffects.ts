import type { SpriteDefinition } from './sprite'
import type { PlacedFrame, Size } from './spritePlacement'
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

/** Where the base frame of an effect is without its offset, so that it is in the middle of something with these bounds. */
export function effectOrigin(bounds: Size & { x: number; y: number }, { baseFrameWidth, baseFrameHeight }: Pick<SpriteDefinition, 'baseFrameWidth' | 'baseFrameHeight'>) {
  return { x: bounds.x + Math.round((bounds.width - baseFrameWidth) / 2), y: bounds.y + Math.round((bounds.height - baseFrameHeight) / 2) }
}
