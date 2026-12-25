import { getSpriteFrameSourceRect, type SpriteFrame } from './sprite'

export type Facing = 'up' | 'down' | 'left' | 'right'
export const FACINGS: readonly Facing[] = ['up', 'down', 'left', 'right']
export type HorizontalFacing = Extract<Facing, 'left' | 'right'>

export type HeldFrame = {
  /** The sprite whose image the frame is cut from. Null is the sprite that owns the action. */
  spriteId: number | null
  frame: SpriteFrame
  /** Upper left corner of the art, relative to the upper left corner of the base frame. Can be negative. */
  offsetX: number
  offsetY: number
  order: 'front' | 'back'
  /** Shows the art mirrored, at the same place. */
  flip?: boolean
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
  /** Moves the pose from its place at the upper left corner of the base frame. Can be negative. */
  bodyOffsetX?: number
  bodyOffsetY?: number
  held: HeldFrame | null
}

/** Only left and right can mirror each other, and the source must have its own steps. */
export type SpriteActionSequence =
  | { steps: SpriteActionStep[] }
  | { mirrorOf: HorizontalFacing }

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
}

export type ResolvedVisualStep = {
  id: string
  duration: number
  body: PlacedFrame | null
  held: (PlacedFrame & Pick<HeldFrame, 'spriteId' | 'order'>) | null
}

export type SpriteActionProblem = 'missing_sequence' | 'broken_mirror'

export type ResolvedSequence =
  | { ok: true; steps: ResolvedVisualStep[]; isMirrored: boolean }
  | { ok: false; problem: SpriteActionProblem }

/** Reflects a horizontal span about the vertical centerline of the base frame. */
export function mirrorSpan(x: number, width: number, baseFrameWidth: number): number {
  return baseFrameWidth - x - width
}

/**
 * The steps to show for a facing. A mirrored sequence is reflected here and nowhere else, so everything that draws the
 * result must only follow `mirrorX`. The mirror setting of the movement does not matter.
 */
export function resolveSpriteAction(action: SpriteAction, facing: Facing, baseFrame: Size): ResolvedSequence {
  const sequence = action.sequences[facing]
  if (!sequence) return { ok: false, problem: 'missing_sequence' }

  const isMirrored = 'mirrorOf' in sequence
  const source = isMirrored ? mirrorSource(action, facing, sequence.mirrorOf) : sequence
  if (!source) return { ok: false, problem: 'broken_mirror' }
  if (source.steps.length === 0) return { ok: false, problem: isMirrored ? 'broken_mirror' : 'missing_sequence' }

  return { ok: true, isMirrored, steps: source.steps.map((step) => resolveStep(step, isMirrored, baseFrame)) }
}

function mirrorSource(action: SpriteAction, facing: Facing, mirrorOf: Facing): { steps: SpriteActionStep[] } | null {
  const isOpposite = (facing === 'left' && mirrorOf === 'right') || (facing === 'right' && mirrorOf === 'left')
  const source = isOpposite ? action.sequences[mirrorOf] : undefined
  return source && 'steps' in source ? source : null
}

function resolveStep({ id, duration, body, flipBody = false, bodyOffsetX = 0, bodyOffsetY = 0, held }: SpriteActionStep, isMirrored: boolean, baseFrame: Size): ResolvedVisualStep {
  const width = (frame: SpriteFrame) => getSpriteFrameSourceRect(frame, baseFrame.width, baseFrame.height).width
  // A flipped pose that is mirrored again looks like the original.
  const mirrorBody = flipBody !== isMirrored
  // The offset has the direction that is shown, also for a flipped pose. Only a mirrored side reflects it.
  const bodyX = (frame: SpriteFrame) => (mirrorBody ? mirrorSpan(0, width(frame), baseFrame.width) : 0) + (isMirrored ? -bodyOffsetX : bodyOffsetX)

  return {
    id,
    duration,
    body: body && { frame: body, x: bodyX(body), y: bodyOffsetY, mirrorX: mirrorBody },
    held: held && {
      frame: held.frame,
      x: isMirrored ? mirrorSpan(held.offsetX, width(held.frame), baseFrame.width) : held.offsetX,
      y: held.offsetY,
      mirrorX: (held.flip ?? false) !== isMirrored,
      spriteId: held.spriteId,
      order: held.order,
    },
  }
}
