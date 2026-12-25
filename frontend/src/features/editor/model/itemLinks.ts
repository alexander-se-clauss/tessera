import { deletedContactSteps, type Equipment, type Item, type Loadout } from './equipment'
import { type ActionSet, type ItemActionProblem, type Rect, resolveItemAction } from './itemActions'
import { type Facing, FACINGS, mirrorSpan, type Size, type SpriteAction, type SpriteActionStep } from './spriteActions'

/** The part of a project that connects items with the actions of the player sprite. */
export type ItemLinks = {
  equipment: Pick<Equipment, 'items' | 'actionSets'>
  loadout: Pick<Loadout, 'actionBindings'>
}

export type ItemProblem = ItemActionProblem | 'missing_action_set' | 'missing_held_art' | 'lost_contact_areas'

function linkedAction(item: Item, { equipment, loadout }: ItemLinks, actions: SpriteAction[]) {
  const actionSet = equipment.actionSets.find(({ id }) => id === item.actionSetId)
  const binding = loadout.actionBindings.find(({ actionSetId }) => actionSetId === actionSet?.id)
  return { actionSet, binding, action: actions.find(({ id }) => id === binding?.spriteActionId) }
}

/**
 * What is wrong with an item in general, or null. Directions without steps are not included, because they can be wanted.
 * A missing menu icon is not a problem either, because the item works without it.
 */
export function itemProblem(item: Item, links: ItemLinks, actions: SpriteAction[], spriteIds: ReadonlySet<number>): ItemProblem | null {
  const { actionSet, binding, action } = linkedAction(item, links, actions)
  if (!actionSet) return 'missing_action_set'
  if (!binding) return 'missing_binding'
  if (!action) return 'missing_sprite_action'
  if (hasLostArt(action, spriteIds)) return 'missing_held_art'
  return deletedContactSteps(actionSet, action).length > 0 ? 'lost_contact_areas' : null
}

/** Whether something that was set up does not work any more. An item that is not finished yet is not broken. */
export function isBroken(problem: ItemProblem | null): boolean {
  return problem === 'missing_sprite_action' || problem === 'missing_held_art' || problem === 'lost_contact_areas'
}

function hasLostArt({ sequences }: SpriteAction, spriteIds: ReadonlySet<number>): boolean {
  return Object.values(sequences).some((sequence) => 'steps' in sequence && sequence.steps.some(({ held }) => (
    held && held.spriteId !== null && !spriteIds.has(held.spriteId)
  )))
}

// ── Before a sprite is saved ───────────────────────────────────────────────

export type ItemLoss = {
  item: Item
  /** The whole animation, or null if only some directions lose something. */
  animation: string | null
  /** Directions without steps after the change. */
  facings: Facing[]
  /** Directions that hit in fewer steps than before. */
  areas: Facing[]
}

/** What items can do with the actions before a change of the player sprite, and cannot do after it. */
export function itemLosses(links: ItemLinks, before: SpriteAction[], after: SpriteAction[]): ItemLoss[] {
  // Which steps exist and have an area does not depend on the size.
  const baseFrame = { width: 1, height: 1 }
  const bindings = links.loadout.actionBindings
  return links.equipment.items.flatMap((item): ItemLoss[] => {
    const { actionSet, action } = linkedAction(item, links, before)
    if (!actionSet || !action) return []
    if (!after.some(({ id }) => id === action.id)) return [{ item, animation: action.name, facings: [], areas: [] }]

    const facings: Facing[] = []
    const areas: Facing[] = []
    for (const facing of FACINGS) {
      const [old, next] = [before, after].map((actions) => resolveItemAction(actionSet, { baseFrame, actions, bindings }, facing))
      if (!old.ok) continue
      if (!next.ok) facings.push(facing)
      else if (activeSteps(next.action.steps) < activeSteps(old.action.steps)) areas.push(facing)
    }
    return facings.length > 0 || areas.length > 0 ? [{ item, animation: null, facings, areas }] : []
  })
}

const activeSteps = (steps: Array<{ contactArea: Rect | null }>) => steps.filter(({ contactArea }) => contactArea).length

// ── Repair ─────────────────────────────────────────────────────────────────

/** Gives the area of a deleted step to another one. */
export function moveContactArea(actionSet: ActionSet, fromStepId: string, toStepId: string): ActionSet {
  const { [fromStepId]: area, ...others } = actionSet.behavior.contactAreas
  return area ? { ...actionSet, behavior: { ...actionSet.behavior, contactAreas: { ...others, [toStepId]: area } } } : actionSet
}

/**
 * Areas for a side whose own steps have none, mirrored from the opposite side, step by step. This is the state after a
 * link was replaced by own steps. Null if the sides do not match.
 */
export function mirroredContactAreas(actionSet: ActionSet, action: SpriteAction, facing: Facing, baseFrame: Size): Record<string, Rect> | null {
  if (facing !== 'left' && facing !== 'right') return null
  const { contactAreas } = actionSet.behavior
  const own = stepsOf(action, facing)
  const opposite = stepsOf(action, facing === 'left' ? 'right' : 'left')
  if (own.length !== opposite.length || own.some(({ id }) => Object.hasOwn(contactAreas, id))) return null
  const entries = opposite.flatMap(({ id }, index) => {
    if (!Object.hasOwn(contactAreas, id)) return []
    const area = contactAreas[id]
    return [[own[index].id, { ...area, x: mirrorSpan(area.x, area.width, baseFrame.width) }] as const]
  })
  return entries.length > 0 ? Object.fromEntries(entries) : null
}

function stepsOf({ sequences }: SpriteAction, facing: Facing): SpriteActionStep[] {
  const sequence = sequences[facing]
  return sequence && 'steps' in sequence ? sequence.steps : []
}
