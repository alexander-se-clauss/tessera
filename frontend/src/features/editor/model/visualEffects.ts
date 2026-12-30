import type { SpriteDefinition } from './sprite'
import type { PlacedFrame } from './spriteActions'
import { placeFrame, stateArt } from './spriteAnimation'

/** Shows a state of a sprite of the project once at a place in the world, without an actor. */
export type VisualEffect = {
  spriteId: number
  stateId: string
  /** Moves the base frame from the place where the effect happens. Whole pixels, can be negative. */
  offsetX: number
  offsetY: number
}

/** The frames of exactly this state, or none if it is missing, empty or a broken link. Another state would show wrong art. */
export function effectFrames({ states }: Pick<SpriteDefinition, 'states'>, stateId: string): PlacedFrame[] {
  const state = states.find(({ id }) => id === stateId)
  const art = state && stateArt(states, state)
  return art ? art.source.frames.map((frame) => placeFrame(frame, art)) : []
}
