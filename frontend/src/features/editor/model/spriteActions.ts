import { getSpriteFrameSourceRect, type SpriteFrame } from './sprite'
import { type MirrorAxis, mirrorSpan, type PlacedFrame, type PlacedPart, placePart, type Size, type SpritePart } from './spritePlacement'

export type Facing = 'up' | 'down' | 'left' | 'right'
export const FACINGS: readonly Facing[] = ['up', 'down', 'left', 'right']

const OPPOSITE: Record<Facing, Facing> = { up: 'down', down: 'up', left: 'right', right: 'left' }

/** The only side that a facing can mirror. */
export const oppositeSide = (facing: Facing): Facing => OPPOSITE[facing]

export const mirrorAxis = (facing: Facing): MirrorAxis => (facing === 'left' || facing === 'right' ? 'x' : 'y')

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
  /** The held art: pictures behind and in front of the pose. */
  parts: SpritePart[]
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

export type ResolvedVisualStep = {
  id: string
  duration: number
  body: PlacedFrame | null
  parts: PlacedPart[]
}

export type SpriteActionProblem = 'missing_sequence' | 'broken_mirror'

export type ResolvedSequence =
  | { ok: true; steps: ResolvedVisualStep[]; mirroredAxis: MirrorAxis | null }
  | { ok: false; problem: SpriteActionProblem }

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
  const { id, duration, body, flipBody = false, flipBodyY = false, bodyOffsetX = 0, bodyOffsetY = 0, parts } = step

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
  return { id, duration, body: body && placeBody(body), parts: parts.map((part) => placePart(part, axis, baseFrame)) }
}
