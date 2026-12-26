import type { SpriteFrame, SpriteState } from './sprite'

/** The state whose frames a linked state shows mirrored. Null if it is not linked, or if the link is broken. */
export function mirrorSource(states: SpriteState[], { mirrorOf }: SpriteState): SpriteState | null {
  const source = mirrorOf === undefined ? undefined : states.find(({ id }) => id === mirrorOf)
  return source && source.mirrorOf === undefined && source.frames.length > 0 ? source : null
}

/** The frames that a state shows: its own ones, or the ones of the other side, flipped. */
export function shownFrames(states: SpriteState[], state: SpriteState): SpriteFrame[] {
  return state.mirrorOf === undefined ? state.frames : (mirrorSource(states, state)?.frames ?? []).map(flipped)
}

function flipped({ flip, ...frame }: SpriteFrame): SpriteFrame {
  return flip ? frame : { ...frame, flip: true }
}
