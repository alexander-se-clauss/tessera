import { getSpriteFrameSourceRect, type SpriteFrame, type SpriteState } from './sprite'
import { type MirrorAxis, mirrorRect, type Size } from './spriteActions'
import { isComposed, mirroredPart } from './spriteParts'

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
export function shownFrames(states: SpriteState[], state: SpriteState, baseFrame: Size): SpriteFrame[] {
  if (state.mirrorOf === undefined) return state.frames
  const axis = stateMirrorAxis(state)
  const flipped = axis === 'x' ? flippedX : flippedY
  return (mirrorSource(states, state)?.frames ?? []).map((frame) => reflectedParts(flipped(frame), axis, baseFrame))
}

/** The reflection of what `placeFrame` moves. */
function reflectedParts(frame: SpriteFrame, axis: MirrorAxis, baseFrame: Size): SpriteFrame {
  if (!isComposed(frame)) return frame
  const { placeX = 0, placeY = 0, parts, ...rest } = frame
  const { width, height } = getSpriteFrameSourceRect(frame, baseFrame.width, baseFrame.height)
  const { x, y } = mirrorRect({ x: placeX, y: placeY, width, height }, axis, baseFrame)
  return { ...rest, ...(x !== 0 && { placeX: x }), ...(y !== 0 && { placeY: y }), ...(parts && { parts: parts.map((part) => mirroredPart(part, axis, baseFrame)) }) }
}

function flippedX({ flip, flipX = flip, ...frame }: SpriteFrame): SpriteFrame {
  return flipX ? frame : { ...frame, flipX: true }
}

function flippedY({ flipY, ...frame }: SpriteFrame): SpriteFrame {
  return flipY ? frame : { ...frame, flipY: true }
}
