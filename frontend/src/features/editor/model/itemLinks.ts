import { deletedContactSteps, type Equipment, type Item, type Loadout } from './equipment'
import { type ActionBehavior, type ItemActionProblem, type Rect, resolveAction } from './itemActions'
import { type Facing, FACINGS, type SpriteAction } from './spriteActions'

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

/** Whether an action holds art of a deleted sprite. */
export function hasLostArt({ sequences }: SpriteAction, spriteIds: ReadonlySet<number>): boolean {
  return Object.values(sequences).some((sequence) => 'steps' in sequence && sequence.steps.some(({ held }) => (
    held && held.spriteId !== null && !spriteIds.has(held.spriteId)
  )))
}

// ── Before a sprite is saved ───────────────────────────────────────────────

/** What is gone from an animation that something uses. */
export type ActionLoss = {
  /** The whole animation, or null if only some directions lose something. */
  animation: string | null
  /** Directions without steps after the change. */
  facings: Facing[]
  /** Directions that hit in fewer steps than before. */
  areas: Facing[]
}

export type ItemLoss = ActionLoss & { item: Item }

/** What items can do with the actions before a change of the player sprite, and cannot do after it. */
export function itemLosses(links: ItemLinks, before: SpriteAction[], after: SpriteAction[]): ItemLoss[] {
  return links.equipment.items.flatMap((item): ItemLoss[] => {
    const { actionSet, action } = linkedAction(item, links, before)
    const loss = actionSet && action && actionLoss(actionSet.behavior, action, before, after)
    return loss ? [{ item, ...loss }] : []
  })
}

/** What a behavior can do with an action before a change of the sprite, and cannot do after it. Null if nothing is lost. */
export function actionLoss(behavior: ActionBehavior, action: SpriteAction, before: SpriteAction[], after: SpriteAction[]): ActionLoss | null {
  if (!after.some(({ id }) => id === action.id)) return { animation: action.name, facings: [], areas: [] }
  // Which steps exist and have an area does not depend on the size.
  const baseFrame = { width: 1, height: 1 }
  const facings: Facing[] = []
  const areas: Facing[] = []
  for (const facing of FACINGS) {
    const [old, next] = [before, after].map((actions) => resolveAction(behavior, action.id, { baseFrame, actions }, facing))
    if (!old.ok) continue
    if (!next.ok) facings.push(facing)
    else if (activeSteps(next.action.steps) < activeSteps(old.action.steps)) areas.push(facing)
  }
  return facings.length > 0 || areas.length > 0 ? { animation: null, facings, areas } : null
}

const activeSteps = (steps: Array<{ contactArea: Rect | null }>) => steps.filter(({ contactArea }) => contactArea).length
