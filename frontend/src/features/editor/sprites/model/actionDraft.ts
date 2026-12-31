import {
  type Facing, FACINGS, mirrorAxis, type MirrorAxis, oppositeSide, type Size, type SpriteAction, type SpriteActionSequence, type SpriteActionStep, type SpritePart,
} from '../../model/spriteActions'
import { actionSpriteIds, mirroredPart, stepArt, withStepArt } from '../../model/spriteParts'

/** The same limits as in the backend. */
export const ACTION_LIMITS = { name: 120, duration: 10_000, offset: 512 }

const DEFAULT_DURATION = 100

export function makeAction(name: string): SpriteAction {
  return { id: crypto.randomUUID(), name, sequences: {} }
}

/** The own steps of the facing. Empty if there are none, or if it mirrors the other side. */
export function ownSteps({ sequences }: SpriteAction, facing: Facing): SpriteActionStep[] {
  const sequence = sequences[facing]
  return sequence && 'steps' in sequence ? sequence.steps : []
}

/** The side that the facing mirrors, or null if it does not. */
export function linkedSide({ sequences }: SpriteAction, facing: Facing): Facing | null {
  const sequence = sequences[facing]
  return sequence && 'mirrorOf' in sequence ? sequence.mirrorOf : null
}

/** The other side, if the facing can mirror it. Steps that only show the idle pose are nothing to mirror. */
export function linkableSide(action: SpriteAction, facing: Facing): Facing | null {
  const side = oppositeSide(facing)
  return ownSteps(action, side).some((step) => step.body || stepArt(step).length > 0) && linkedSide(action, facing) === null ? side : null
}

export const linkSide = (action: SpriteAction, facing: Facing, mirrorOf: Facing) => withSequence(action, facing, { mirrorOf })

/** Replaces the link by own steps that look the same. They get new IDs, because an ID is unique within the sprite. */
export function unlinkSide(action: SpriteAction, facing: Facing, baseFrame: Size): SpriteAction {
  const side = linkedSide(action, facing)
  return side ? withSteps(action, facing, ownSteps(action, side).map((step) => mirroredCopy(step, mirrorAxis(facing), baseFrame))) : action
}

function mirroredCopy({ flipBody, flipBodyY, bodyOffsetX = 0, bodyOffsetY = 0, held, parts, ...step }: SpriteActionStep, axis: MirrorAxis, baseFrame: Size): SpriteActionStep {
  const copy: SpriteActionStep = { ...step, id: crypto.randomUUID(), held: null }
  if (step.body && !flipBody === (axis === 'x')) copy.flipBody = true
  if (step.body && !flipBodyY === (axis === 'y')) copy.flipBodyY = true
  if (bodyOffsetX) copy.bodyOffsetX = axis === 'x' ? -bodyOffsetX : bodyOffsetX
  if (bodyOffsetY) copy.bodyOffsetY = axis === 'y' ? -bodyOffsetY : bodyOffsetY
  Object.assign(copy, withStepArt(stepArt<SpritePart>({ held, parts }).map((part) => {
    const mirrored = mirroredPart(part, axis, baseFrame)
    return { ...mirrored, offsetX: limitOffset(mirrored.offsetX), offsetY: limitOffset(mirrored.offsetY) }
  })))
  return copy
}

export const limitOffset = (offset: number) => Math.max(-ACTION_LIMITS.offset, Math.min(ACTION_LIMITS.offset, Math.round(offset)))

/** A step without its own pose shows the idle pose, at its usual place. */
export const NO_POSE: Partial<SpriteActionStep> = { body: null, flipBody: false, flipBodyY: undefined, bodyOffsetX: undefined, bodyOffsetY: undefined }

/** Adds a step after the one at `index`, keeping only its timing. */
export function addStep(action: SpriteAction, facing: Facing, index: number, changes: Partial<SpriteActionStep> = {}): SpriteAction {
  const steps = ownSteps(action, facing)
  const duration = steps[index]?.duration ?? DEFAULT_DURATION
  const step = { duration, body: null, held: null, ...changes, id: crypto.randomUUID() }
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
  if (actionSpriteIds([action]).some((id) => !spriteIds.has(id))) return 'Held art of a deleted sprite'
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
      ? sequence.steps.map(({ duration, body, flipBody, flipBodyY, bodyOffsetX, bodyOffsetY, held, parts = [] }) => [duration, body, flipBody ?? false, flipBodyY ?? false, bodyOffsetX ?? 0, bodyOffsetY ?? 0, held, ...parts])
      : sequence ?? null
  })]
}
