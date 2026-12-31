import type { ProjectSounds } from './soundCues'
import { type Facing, resolveSpriteAction, type ResolvedVisualStep, type SpriteAction, type SpriteActionProblem } from './spriteActions'
import { type MirrorAxis, mirrorRect, type Size } from './spritePlacement'

export type Rect = { x: number; y: number; width: number; height: number }

/** Hits what is inside of an area next to the actor. The actor cannot move or turn until the last step is over. */
export type DirectionalContact = {
  type: 'directional_contact'
  /** Chosen by the creator. Targets decide by this tag how they respond. */
  contactTag: string
  damage: number
  /**
   * The active areas by the ID of the step, as authored for the facing that owns the step. The origin is the upper left
   * corner of the base frame. A step without an area hits nothing.
   */
  contactAreas: Record<string, Rect>
}

/** A new kind of behavior is another member of this union, told apart by `type`. */
export type ActionBehavior = DirectionalContact

/** What an item does. Several items can use the same set, and nothing in it depends on the item. */
export type ActionSet = {
  id: string
  name: string
  behavior: ActionBehavior
  /** Replaces sounds of the project. */
  sounds?: ProjectSounds | null
}

/** Tells which animation of its sprite an actor uses for an action set. */
export type ActionBinding = { actionSetId: string; spriteActionId: string }

export type ActionActor = {
  baseFrame: Size
  actions: SpriteAction[]
  bindings: ActionBinding[]
}

export type ResolvedActionStep = ResolvedVisualStep & {
  /** The active area relative to the actor, already mirrored. */
  contactArea: Rect | null
}

/** An animation of an actor and its behavior for one facing. It does not know what started it. */
export type ResolvedAction = {
  spriteActionId: string
  facing: Facing
  behavior: ActionBehavior
  steps: ResolvedActionStep[]
}

export type ResolvedItemAction = ResolvedAction & { actionSetId: string }

export type ActionProblem = 'missing_sprite_action' | SpriteActionProblem
export type ItemActionProblem = 'missing_binding' | ActionProblem

export type ActionResult =
  | { ok: true; action: ResolvedAction }
  | { ok: false; problem: ActionProblem }

export type ItemActionResult =
  | { ok: true; action: ResolvedItemAction }
  | { ok: false; problem: ItemActionProblem }

/** Resolves the action that the actor uses for the action set. */
export function resolveItemAction(actionSet: ActionSet, actor: ActionActor, facing: Facing): ItemActionResult {
  const binding = actor.bindings.find((candidate) => candidate.actionSetId === actionSet.id)
  if (!binding) return { ok: false, problem: 'missing_binding' }

  const resolved = resolveAction(actionSet.behavior, binding.spriteActionId, actor, facing)
  return resolved.ok ? { ok: true, action: { ...resolved.action, actionSetId: actionSet.id } } : resolved
}

/**
 * Combines an animation of the actor with a behavior. Everything is found by ID. A broken link is reported and never
 * replaced by something with a similar name.
 */
export function resolveAction(behavior: ActionBehavior, spriteActionId: string, actor: Pick<ActionActor, 'baseFrame' | 'actions'>, facing: Facing): ActionResult {
  const spriteAction = actor.actions.find((candidate) => candidate.id === spriteActionId)
  if (!spriteAction) return { ok: false, problem: 'missing_sprite_action' }

  const sequence = resolveSpriteAction(spriteAction, facing, actor.baseFrame)
  if (!sequence.ok) return sequence

  const steps = sequence.steps.map((step) => ({
    ...step,
    contactArea: contactAreaOf(behavior, step.id, sequence.mirroredAxis, actor.baseFrame),
  }))
  return { ok: true, action: { spriteActionId, facing, behavior, steps } }
}

function contactAreaOf(behavior: ActionBehavior, stepId: string, mirroredAxis: MirrorAxis | null, baseFrame: Size): Rect | null {
  if (!Object.hasOwn(behavior.contactAreas, stepId)) return null
  return mirrorRect(behavior.contactAreas[stepId], mirroredAxis, baseFrame)
}

/** The active area in world pixels. `origin` is the upper left corner of the base frame of the actor. */
export function contactWorldRect(step: ResolvedActionStep, origin: { x: number; y: number }): Rect | null {
  const area = step.contactArea
  return area && { ...area, x: origin.x + area.x, y: origin.y + area.y }
}

/** Areas that only touch at an edge do not overlap. */
export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}
