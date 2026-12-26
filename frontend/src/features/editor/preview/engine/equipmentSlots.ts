import type { Equipment, Item, Loadout } from '../../model/equipment'
import type { ActionSet } from '../../model/itemActions'
import { type SlotIndex, SLOTS } from './controls'
import type { Inventory } from './PlayerState'

/** Which items somebody has, and which of them are in the slots. */
export type ItemHoldings = Pick<Inventory, 'ownedItems' | 'equipment'>

/** The items and the slots at the start of the game. IDs that the project does not have any more are left out. */
export function applyLoadout(inventory: Inventory, { items }: Pick<Equipment, 'items'>, loadout: Loadout | null | undefined): void {
  const existing = new Set(items.map(({ id }) => id))
  inventory.ownedItems = new Set(loadout?.ownedItemIds.filter((id) => existing.has(id)))
  inventory.equipment = [null, null]
  for (const slot of SLOTS) {
    const id = loadout?.startingSlots[slot] ?? null
    if (id !== null && inventory.ownedItems.has(id) && !inventory.equipment.includes(id)) inventory.equipment[slot] = id
  }
}

/** A new item also goes into the first empty slot. It never replaces another one. */
export function pickUpItem({ ownedItems, equipment }: Inventory, itemId: string): void {
  ownedItems.add(itemId)
  if (equipment.includes(itemId)) return
  const free = SLOTS.find((slot) => equipment[slot] === null)
  if (free !== undefined) equipment[free] = itemId
}

export function removeItem({ ownedItems, equipment }: Inventory, itemId: string): void {
  ownedItems.delete(itemId)
  for (const slot of SLOTS) if (equipment[slot] === itemId) equipment[slot] = null
}

/** Puts an owned item into the slot. If it is in the other slot, both change places. If it is there already, the slot gets empty. */
export function assignItem({ ownedItems, equipment }: ItemHoldings, slot: SlotIndex, itemId: string): void {
  if (!ownedItems.has(itemId)) return
  const other: SlotIndex = slot === 0 ? 1 : 0
  if (equipment[slot] === itemId) {
    equipment[slot] = null
    return
  }
  if (equipment[other] === itemId) equipment[other] = equipment[slot]
  equipment[slot] = itemId
}

export type SlotAction = { item: Item; actionSet: ActionSet }

/** What the button of the slot does right now. Null if the slot is empty, or if its item is not owned or has no action. */
export function slotAction({ ownedItems, equipment }: Inventory, { items, actionSets }: Pick<Equipment, 'items' | 'actionSets'>, slot: SlotIndex): SlotAction | null {
  const itemId = equipment[slot]
  if (itemId === null || !ownedItems.has(itemId)) return null
  const item = items.find(({ id }) => id === itemId)
  const actionSet = actionSets.find(({ id }) => id === item?.actionSetId)
  return item && actionSet ? { item, actionSet } : null
}
