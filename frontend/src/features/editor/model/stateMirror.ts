import type { SpriteFrame, SpriteState } from './sprite'
import type { MirrorAxis } from './spriteActions'

/** The state whose frames a linked state shows mirrored. Null if it is not linked, or if the link is broken. */
export function mirrorSource(states: SpriteState[], { mirrorOf }: SpriteState): SpriteState | null {
  const source = mirrorOf === undefined ? undefined : states.find(({ id }) => id === mirrorOf)
  return source && source.mirrorOf === undefined && source.frames.length > 0 ? source : null
}

/** The axis along which a linked state reflects its source. The editor links only names with the side as ending. */
export function stateMirrorAxis({ name }: SpriteState): MirrorAxis {
  return /_(up|down)$/.test(name) ? 'y' : 'x'
}

/** The frames that a state shows: its own ones, or the ones of the other side, flipped. */
export function shownFrames(states: SpriteState[], state: SpriteState): SpriteFrame[] {
  if (state.mirrorOf === undefined) return state.frames
  const flipped = stateMirrorAxis(state) === 'x' ? flippedX : flippedY
  return (mirrorSource(states, state)?.frames ?? []).map(flipped)
}

function flippedX({ flip, flipX = flip, ...frame }: SpriteFrame): SpriteFrame {
  return flipX ? frame : { ...frame, flipX: true }
}

function flippedY({ flipY, ...frame }: SpriteFrame): SpriteFrame {
  return flipY ? frame : { ...frame, flipY: true }
}
