import { getSpriteFrameSourceRect, type SpriteFrame } from './sprite'
import { placePart } from './spriteParts'

export type Facing = 'up' | 'down' | 'left' | 'right'
export const FACINGS: readonly Facing[] = ['up', 'down', 'left', 'right']

/** The axis along which a side is reflected. X swaps left and right, Y swaps up and down. */
export type MirrorAxis = 'x' | 'y'

const OPPOSITE: Record<Facing, Facing> = { up: 'down', down: 'up', left: 'right', right: 'left' }

/** The only side that a facing can mirror. */
export const oppositeSide = (facing: Facing): Facing => OPPOSITE[facing]

export const mirrorAxis = (facing: Facing): MirrorAxis => (facing === 'left' || facing === 'right' ? 'x' : 'y')

/** A picture beside the pose of a step or the frame of a state, such as held art. */
export type SpritePart = {
  /** The sprite whose image the frame is cut from. Null is the sprite that owns the action or the state. */
  spriteId: number | null
  frame: SpriteFrame
  /** Upper left corner of the art, relative to the upper left corner of the base frame. Can be negative. */
  offsetX: number
  offsetY: number
  /** Relative to the pose or the frame. Of several parts on the same side, a later one is in front of an earlier one. */
  order: 'front' | 'back'
  /** Shows the art mirrored, at the same place. */
  flip?: boolean
  /** Shows the art upside down, at the same place. */
  flipY?: boolean
}

export type SpriteActionStep = {
  /** Never changes. Contact areas refer to it, so it must be unique within the action. */
  id: string
  /** In milliseconds. */
  duration: number
  /** Null keeps the idle pose of the facing. */
  body: SpriteFrame | null
  /** Shows the pose mirrored about the vertical centerline of the base frame. */
  flipBody?: boolean
  /** Shows the pose mirrored about the horizontal centerline of the base frame. */
  flipBodyY?: boolean
  /** Moves the pose from its place at the upper left corner of the base frame. Can be negative. */
  bodyOffsetX?: number
  bodyOffsetY?: number
  held: SpritePart | null
  /** More parts after the held art, see `stepArt`. */
  parts?: SpritePart[]
}

/** Only the opposite side can be mirrored, and it must have its own steps. */
export type SpriteActionSequence =
  | { steps: SpriteActionStep[] }
  | { mirrorOf: Facing }

/** A custom animation that belongs to a sprite. The name is only a label and has no meaning for the game. */
export type SpriteAction = {
  id: string
  name: string
  sequences: Partial<Record<Facing, SpriteActionSequence>>
}

export type Size = { width: number; height: number }

/** A frame with its place relative to the upper left corner of the unmirrored base frame. */
export type PlacedFrame = {
  frame: SpriteFrame
  x: number
  y: number
  mirrorX: boolean
  mirrorY?: boolean
  /** More pictures that belong to the frame. */
  parts?: PlacedPart[]
}

export type PlacedPart = Omit<PlacedFrame, 'parts'> & Pick<SpritePart, 'spriteId' | 'order'>

export type ResolvedVisualStep = {
  id: string
  duration: number
  body: PlacedFrame | null
  held: PlacedPart | null
  parts?: PlacedPart[]
}

export type SpriteActionProblem = 'missing_sequence' | 'broken_mirror'

export type ResolvedSequence =
  | { ok: true; steps: ResolvedVisualStep[]; mirroredAxis: MirrorAxis | null }
  | { ok: false; problem: SpriteActionProblem }

/** Reflects a span of one axis about the centerline of the base frame. */
export function mirrorSpan(start: number, length: number, baseFrameLength: number): number {
  return baseFrameLength - start - length
}

/** Reflects an area about the centerline of the base frame. Without an axis, it stays as it is. */
export function mirrorRect<T extends Size & { x: number; y: number }>(rect: T, axis: MirrorAxis | null, baseFrame: Size): T {
  if (axis === 'x') return { ...rect, x: mirrorSpan(rect.x, rect.width, baseFrame.width) }
  return axis === 'y' ? { ...rect, y: mirrorSpan(rect.y, rect.height, baseFrame.height) } : rect
}

/**
 * The steps to show for a facing. A mirrored sequence is reflected here and nowhere else, so everything that draws the
 * result must only follow `mirrorX` and `mirrorY`. Mirrored states do not matter.
 */
export function resolveSpriteAction(action: SpriteAction, facing: Facing, baseFrame: Size): ResolvedSequence {
  const sequence = action.sequences[facing]
  if (!sequence) return { ok: false, problem: 'missing_sequence' }

  const isMirrored = 'mirrorOf' in sequence
  const source = isMirrored ? mirrorSource(action, facing, sequence.mirrorOf) : sequence
  if (!source) return { ok: false, problem: 'broken_mirror' }
  if (source.steps.length === 0) return { ok: false, problem: isMirrored ? 'broken_mirror' : 'missing_sequence' }

  const mirroredAxis = isMirrored ? mirrorAxis(facing) : null
  return { ok: true, mirroredAxis, steps: source.steps.map((step) => resolveStep(step, mirroredAxis, baseFrame)) }
}

function mirrorSource(action: SpriteAction, facing: Facing, mirrorOf: Facing): { steps: SpriteActionStep[] } | null {
  const source = mirrorOf === oppositeSide(facing) ? action.sequences[mirrorOf] : undefined
  return source && 'steps' in source ? source : null
}

function resolveStep(step: SpriteActionStep, axis: MirrorAxis | null, baseFrame: Size): ResolvedVisualStep {
  const { id, duration, body, flipBody = false, flipBodyY = false, bodyOffsetX = 0, bodyOffsetY = 0, held, parts } = step

  const placeBody = (frame: SpriteFrame): PlacedFrame => {
    const { width, height } = getSpriteFrameSourceRect(frame, baseFrame.width, baseFrame.height)
    // A flipped pose that is mirrored again looks like the original.
    const mirrorX = flipBody !== (axis === 'x')
    const mirrorY = flipBodyY !== (axis === 'y')
    // The offset has the direction that is shown, also for a flipped pose. Only a mirrored side reflects it.
    return {
      frame,
      x: (mirrorX ? mirrorSpan(0, width, baseFrame.width) : 0) + (axis === 'x' ? -bodyOffsetX : bodyOffsetX),
      y: (mirrorY ? mirrorSpan(0, height, baseFrame.height) : 0) + (axis === 'y' ? -bodyOffsetY : bodyOffsetY),
      mirrorX,
      ...(mirrorY && { mirrorY }),
    }
  }
  const place = (part: SpritePart) => placePart(part, axis, baseFrame)
  return { id, duration, body: body && placeBody(body), held: held && place(held), ...(parts && { parts: parts.map(place) }) }
}
