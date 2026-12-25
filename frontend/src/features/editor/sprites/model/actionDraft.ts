import { getSpriteFrameSourceRect } from '../../model/sprite'
import {
  type Facing, FACINGS, type HorizontalFacing, mirrorSpan, type Size, type SpriteAction, type SpriteActionSequence, type SpriteActionStep,
} from '../../model/spriteActions'

/** The same limits as in the backend. */
export const ACTION_LIMITS = { name: 120, duration: 10_000, offset: 512 }

const DEFAULT_DURATION = 100

export function makeAction(name: string): SpriteAction {
  return { id: crypto.randomUUID(), name, sequences: {} }
}

export function oppositeSide(facing: Facing): HorizontalFacing | null {
  if (facing === 'left') return 'right'
  return facing === 'right' ? 'left' : null
}

/** The own steps of the facing. Empty if there are none, or if it mirrors the other side. */
export function ownSteps({ sequences }: SpriteAction, facing: Facing): SpriteActionStep[] {
  const sequence = sequences[facing]
  return sequence && 'steps' in sequence ? sequence.steps : []
}

/** The side that the facing mirrors, or null if it does not. */
export function linkedSide({ sequences }: SpriteAction, facing: Facing): HorizontalFacing | null {
  const sequence = sequences[facing]
  return sequence && 'mirrorOf' in sequence ? sequence.mirrorOf : null
}

/** The other side, if the facing can mirror it. */
export function linkableSide(action: SpriteAction, facing: Facing): HorizontalFacing | null {
  const side = oppositeSide(facing)
  return side && ownSteps(action, side).length > 0 && linkedSide(action, facing) === null ? side : null
}

export const linkSide = (action: SpriteAction, facing: Facing, mirrorOf: HorizontalFacing) => withSequence(action, facing, { mirrorOf })

/** Replaces the link by own steps that look the same. They get new IDs, because an ID is unique within the sprite. */
export function unlinkSide(action: SpriteAction, facing: Facing, baseFrame: Size): SpriteAction {
  const side = linkedSide(action, facing)
  return side ? withSteps(action, facing, ownSteps(action, side).map((step) => mirroredCopy(step, baseFrame))) : action
}

function mirroredCopy({ flipBody, bodyOffsetX, held, ...step }: SpriteActionStep, baseFrame: Size): SpriteActionStep {
  const copy: SpriteActionStep = { ...step, id: crypto.randomUUID(), held: null }
  if (step.body && !flipBody) copy.flipBody = true
  if (bodyOffsetX) copy.bodyOffsetX = -bodyOffsetX
  if (held) {
    const { flip, ...art } = held
    const { width } = getSpriteFrameSourceRect(held.frame, baseFrame.width, baseFrame.height)
    copy.held = { ...art, offsetX: limitOffset(mirrorSpan(held.offsetX, width, baseFrame.width)), ...(!flip && { flip: true }) }
  }
  return copy
}

export const limitOffset = (offset: number) => Math.max(-ACTION_LIMITS.offset, Math.min(ACTION_LIMITS.offset, Math.round(offset)))

/** A step without its own pose shows the idle pose, at its usual place. */
export const NO_POSE: Partial<SpriteActionStep> = { body: null, flipBody: false, bodyOffsetX: undefined, bodyOffsetY: undefined }

/** Adds a step after the one at `index`, as a copy of it. The first step has no pose and no art. */
export function addStep(action: SpriteAction, facing: Facing, index: number, changes: Partial<SpriteActionStep> = {}): SpriteAction {
  const steps = ownSteps(action, facing)
  const template = steps[index] ?? { duration: DEFAULT_DURATION, body: null, held: null }
  const step = { ...template, ...changes, id: crypto.randomUUID() }
  return withSteps(action, facing, steps.toSpliced(index + 1, 0, step))
}

export function changeStep(action: SpriteAction, facing: Facing, index: number, changes: Partial<SpriteActionStep>): SpriteAction {
  return withSteps(action, facing, ownSteps(action, facing).map((step, current) => (current === index ? { ...step, ...changes } : step)))
}

export function removeStep(action: SpriteAction, facing: Facing, index: number): SpriteAction {
  return withSteps(action, facing, ownSteps(action, facing).toSpliced(index, 1))
}

function withSteps(action: SpriteAction, facing: Facing, steps: SpriteActionStep[]): SpriteAction {
  return withSequence(action, facing, steps.length > 0 ? { steps } : undefined)
}

function withSequence(action: SpriteAction, facing: Facing, sequence: SpriteActionSequence | undefined): SpriteAction {
  const sequences = { ...action.sequences, [facing]: sequence }
  if (!sequence) delete sequences[facing]
  return { ...action, sequences }
}

/** Why the action cannot be saved, or null if it can. */
export function actionError(action: SpriteAction): string | null {
  if (!action.name.trim()) return 'Name is empty'
  if (action.name.length > ACTION_LIMITS.name) return `Name is longer than ${ACTION_LIMITS.name} characters`
  const broken = FACINGS.find((facing) => {
    const side = linkedSide(action, facing)
    return side && ownSteps(action, side).length === 0
  })
  return broken ? `${facingLabel(broken)} mirrors ${linkedSide(action, broken)}, which has no steps` : null
}

/** What is not complete yet, but can be saved. */
export function actionHint(action: SpriteAction, spriteIds: ReadonlySet<number>): string | null {
  const steps = FACINGS.flatMap((facing) => ownSteps(action, facing))
  if (steps.some(({ held }) => held && held.spriteId !== null && !spriteIds.has(held.spriteId))) return 'Held art of a deleted sprite'
  const empty = FACINGS.filter((facing) => !action.sequences[facing])
  if (empty.length === FACINGS.length) return 'No steps'
  return empty.length > 0 ? `No steps for ${empty.join(', ')}` : null
}

export const facingLabel = (facing: Facing) => facing[0].toUpperCase() + facing.slice(1)

/** What the user can change, for comparing two actions. */
export function actionContent({ name, sequences }: SpriteAction) {
  return [name, FACINGS.map((facing) => {
    const sequence = sequences[facing]
    return sequence && 'steps' in sequence
      ? sequence.steps.map(({ duration, body, flipBody, bodyOffsetX, bodyOffsetY, held }) => [duration, body, flipBody ?? false, bodyOffsetX ?? 0, bodyOffsetY ?? 0, held])
      : sequence ?? null
  })]
}
