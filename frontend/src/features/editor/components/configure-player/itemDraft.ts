import type { Item } from '../../model/equipment'
import type { ActionSet, Rect } from '../../model/itemActions'
import type { Facing, Size } from '../../model/spriteActions'
import { bindAction, type PlayerDraft, setOwned } from './playerDraft'

/** The same limits as in `EquipmentValidation` of the backend. */
export const EQUIPMENT_LIMITS = { name: 120, damage: 999, pixels: 512 }

/** "Item 3", if "Item 1" and "Item 2" exist. */
function nextName(prefix: string, taken: Array<{ name: string }>) {
  const names = new Set(taken.map(({ name }) => name))
  let number = 1
  while (names.has(`${prefix} ${number}`)) number++
  return `${prefix} ${number}`
}

/** Short enough to be typed into a pickup. Random, because older pickups can still name an item that was deleted. */
function newItemId(items: Item[]): string {
  let id: string
  do id = `item-${crypto.randomUUID().slice(0, 8)}`
  while (items.some((item) => item.id === id))
  return id
}

// ── Items ──────────────────────────────────────────────────────────────────

/** Adds an item without an icon and an action. */
export function addItem(draft: PlayerDraft): { draft: PlayerDraft; itemId: string } {
  const { items } = draft.equipment
  const item: Item = { id: newItemId(items), name: nextName('Item', items), icon: null, actionSetId: null }
  return { draft: withItems(draft, [...items, item]), itemId: item.id }
}

export function changeItem(draft: PlayerDraft, itemId: string, changes: Partial<Omit<Item, 'id'>>): PlayerDraft {
  return withItems(draft, draft.equipment.items.map((item) => (item.id === itemId ? { ...item, ...changes } : item)))
}

/** The player does not own the item any more either. Its action stays, because other items can use it. */
export function removeItem(draft: PlayerDraft, itemId: string): PlayerDraft {
  return { ...withItems(draft, draft.equipment.items.filter(({ id }) => id !== itemId)), loadout: setOwned(draft.loadout, itemId, false) }
}

const withItems = (draft: PlayerDraft, items: Item[]): PlayerDraft => ({ ...draft, equipment: { ...draft.equipment, items } })

// ── Action sets ────────────────────────────────────────────────────────────

/** Gives the item a new action. Without an animation and areas, it does nothing yet. */
export function addActionSet(draft: PlayerDraft, itemId: string): PlayerDraft {
  const { actionSets } = draft.equipment
  return assignNewSet(draft, itemId, {
    id: crypto.randomUUID(),
    name: nextName('Action', actionSets),
    behavior: { type: 'directional_contact', contactTag: 'hit', damage: 1, contactAreas: {} },
  })
}

/** Gives the item its own copy of its action, with the same animation. */
export function duplicateActionSet(draft: PlayerDraft, itemId: string): PlayerDraft {
  const item = draft.equipment.items.find(({ id }) => id === itemId)
  const original = draft.equipment.actionSets.find(({ id }) => id === item?.actionSetId)
  if (!original) return draft
  const copy: ActionSet = { ...structuredClone(original), id: crypto.randomUUID(), name: `${original.name.slice(0, EQUIPMENT_LIMITS.name - 5)} copy` }
  const binding = draft.loadout.actionBindings.find(({ actionSetId }) => actionSetId === original.id)
  const next = assignNewSet(draft, itemId, copy)
  return binding ? { ...next, loadout: bindAction(next.loadout, copy.id, binding.spriteActionId) } : next
}

function assignNewSet(draft: PlayerDraft, itemId: string, actionSet: ActionSet): PlayerDraft {
  return changeItem(withActionSets(draft, [...draft.equipment.actionSets, actionSet]), itemId, { actionSetId: actionSet.id })
}

export function changeActionSet(draft: PlayerDraft, actionSetId: string, change: (actionSet: ActionSet) => ActionSet): PlayerDraft {
  return withActionSets(draft, draft.equipment.actionSets.map((actionSet) => (actionSet.id === actionSetId ? change(actionSet) : actionSet)))
}

/** Items with this action have none afterwards. */
export function removeActionSet(draft: PlayerDraft, actionSetId: string): PlayerDraft {
  const items = draft.equipment.items.map((item) => (item.actionSetId === actionSetId ? { ...item, actionSetId: null } : item))
  const next = withActionSets(withItems(draft, items), draft.equipment.actionSets.filter(({ id }) => id !== actionSetId))
  return { ...next, loadout: bindAction(next.loadout, actionSetId, null) }
}

const withActionSets = (draft: PlayerDraft, actionSets: ActionSet[]): PlayerDraft => ({ ...draft, equipment: { ...draft.equipment, actionSets } })

export function changeBehavior(actionSet: ActionSet, changes: Partial<Pick<ActionSet['behavior'], 'contactTag' | 'damage'>>): ActionSet {
  return { ...actionSet, behavior: { ...actionSet.behavior, ...changes } }
}

// ── Contact areas ──────────────────────────────────────────────────────────

/** Null removes the area, so that the step hits nothing. */
export function setContactArea(actionSet: ActionSet, stepId: string, area: Rect | null): ActionSet {
  const contactAreas = { ...actionSet.behavior.contactAreas }
  if (area) contactAreas[stepId] = limitArea(area)
  else delete contactAreas[stepId]
  return { ...actionSet, behavior: { ...actionSet.behavior, contactAreas } }
}

const limit = (value: number, min: number) => Math.max(min, Math.min(EQUIPMENT_LIMITS.pixels, Math.round(value)))

function limitArea({ x, y, width, height }: Rect): Rect {
  return { x: limit(x, -EQUIPMENT_LIMITS.pixels), y: limit(y, -EQUIPMENT_LIMITS.pixels), width: limit(width, 1), height: limit(height, 1) }
}

/** As large as the actor, directly in front of it. */
export function defaultContactArea(facing: Facing, { width, height }: Size): Rect {
  const x = { up: 0, down: 0, left: -width, right: width }[facing]
  const y = { up: -height, down: height, left: 0, right: 0 }[facing]
  return { x, y, width, height }
}
