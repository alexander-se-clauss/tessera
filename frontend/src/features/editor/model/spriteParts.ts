import { getSpriteFrameSourceRect, type SpriteFrame, type SpriteState } from './sprite'
import { type MirrorAxis, mirrorRect, type PlacedPart, type Size, type SpriteAction, type SpriteActionStep, type SpritePart } from './spriteActions'

/** The most parts that a frame or a step can have, the held art included. The same limit as in the backend. */
export const MAX_PARTS = 16

/** All parts of a step in their order. The first one is stored as held art, as it was before there could be more. */
export const stepArt = <T extends SpritePart | PlacedPart>({ held, parts = [] }: { held: T | null; parts?: T[] }): T[] => (held ? [held, ...parts] : parts)

/** The change of a step that has exactly these parts. */
export const withStepArt = ([held, ...parts]: Array<SpritePart | undefined>): Pick<SpriteActionStep, 'held' | 'parts'> => ({ held: held ?? null, parts: parts.length > 0 ? parts as SpritePart[] : undefined })

/** Whether a frame of a state shows more than one picture at its usual place. */
export const isComposed = ({ parts, placeX, placeY }: SpriteFrame) => !!parts?.length || !!placeX || !!placeY

/** Where a part is drawn. A mirrored side reflects its area about the base frame. A flipped part that is mirrored looks like the original. */
export function placePart({ frame, offsetX, offsetY, flip = false, flipY = false, spriteId, order }: SpritePart, axis: MirrorAxis | null, baseFrame: Size): PlacedPart {
  const { width, height } = getSpriteFrameSourceRect(frame, baseFrame.width, baseFrame.height)
  const { x, y } = mirrorRect({ x: offsetX, y: offsetY, width, height }, axis, baseFrame)
  const mirrorY = flipY !== (axis === 'y')
  return { frame, x, y, mirrorX: flip !== (axis === 'x'), ...(mirrorY && { mirrorY }), spriteId, order }
}

/** A part that looks like the mirrored one without a link. */
export function mirroredPart(part: SpritePart, axis: MirrorAxis, baseFrame: Size): SpritePart {
  const { x, y, mirrorX, mirrorY } = placePart(part, axis, baseFrame)
  return { spriteId: part.spriteId, frame: part.frame, offsetX: x, offsetY: y, order: part.order, ...(mirrorX && { flip: true }), ...(mirrorY && { flipY: true }) }
}

/**
 * Moves a part one place to the front or to the back. The main picture is between the parts behind it and the ones in
 * front of it, so a part can also pass it.
 */
export function movePart(parts: SpritePart[], index: number, direction: 'front' | 'back'): { parts: SpritePart[]; index: number } {
  const moved = parts[index]
  const drawn: Array<SpritePart | null> = [...parts.filter(({ order }) => order === 'back'), null, ...parts.filter(({ order }) => order === 'front')]
  const from = drawn.indexOf(moved)
  const to = from + (direction === 'front' ? 1 : -1)
  if (to < 0 || to >= drawn.length) return { parts, index }
  drawn[from] = drawn[to]
  drawn[to] = moved
  const main = drawn.indexOf(null)
  const sorted = drawn.flatMap((part, place): SpritePart[] => (part ? [{ ...part, order: place < main ? 'back' : 'front' }] : []))
  return { parts: sorted, index: to > main ? to - 1 : to }
}

/** The other sprites that the parts of these states are cut from. */
export const stateSpriteIds = (states: Array<Pick<SpriteState, 'frames'>>): number[] => states.flatMap(({ frames }) => frames.flatMap(({ parts = [] }) => parts.flatMap(({ spriteId }) => spriteId ?? [])))

/** The other sprites that the parts of these actions are cut from. */
export const actionSpriteIds = (actions: SpriteAction[]): number[] => actions.flatMap(({ sequences }) => Object.values(sequences)).flatMap((sequence) => (
  'steps' in sequence ? sequence.steps.flatMap(stepArt<SpritePart>).flatMap(({ spriteId }) => spriteId ?? []) : []
))
