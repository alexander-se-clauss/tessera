import type { DialogItem, DialogRequest } from '../../model/dialog'
import type { ItemRef } from '../../model/gameplayItems'
import { pickUpItem, removeItem } from './equipmentSlots'
import { MAX_HALF_HEARTS, MAX_RUPEES, PlayerState } from './PlayerState'
import type { LoadedMap } from './types'

/** The items that the project defines. */
type ProjectItems = ReadonlyArray<{ id: string }>

/** What the player has received. An item of the project is "equipment". */
export type Received = { kind: string; itemId: string | null }

export function inventoryScopeId(map: Pick<LoadedMap, 'mapGroupId' | 'id'>): number {
  return map.mapGroupId ?? -map.id
}

/** Returns null if nothing has changed, for example for a heart with full health. */
export function addInventoryItem(
  state: PlayerState,
  scopeId: number,
  itemType: string | undefined,
  amount: number,
  itemId: string | null = null,
): Received | null {
  // The editor offers no amount for a custom item. A stored one belongs to the type that was chosen before.
  return applyGrant(state, scopeId, itemType ?? '', itemType === 'custom' ? 1 : Math.max(1, amount || 1), itemId)
}

/** Check the entire quantity against the current state without reserving it. */
export function canGrantItem(state: PlayerState, scopeId: number, item: ItemRef, amount: number, items: ProjectItems): boolean {
  if (!Number.isSafeInteger(amount) || amount < 1) return false
  const { itemType: kind, itemId } = item
  const { health, inventory } = state
  if (kind === 'equipment' || kind === 'custom') {
    if (!hasId(itemId)) return false
    if (kind === 'custom') return Number.isSafeInteger((inventory.customItems.get(itemId) ?? 0) + amount)
    return amount === 1 && items.some(({ id }) => id === itemId) && !inventory.ownedItems.has(itemId)
  }
  if (itemId !== undefined) return false
  if (isGroupItem(kind)) return amount === 1 && !ownedInGroups(state, kind)[scopeId]
  if (kind === 'small_key') return Number.isSafeInteger((inventory.smallKeys[scopeId] ?? 0) + amount)
  if (kind === 'rupee') return inventory.rupees + amount <= MAX_RUPEES
  if (kind === 'heart') return health.currentHalfHearts + amount <= health.maxHalfHearts
  return kind === 'heart_container' && health.maxHalfHearts + amount * 2 <= MAX_HALF_HEARTS
}

export function grantItem(state: PlayerState, scopeId: number, item: ItemRef, amount: number, items: ProjectItems): boolean {
  if (!canGrantItem(state, scopeId, item, amount, items)) return false
  applyGrant(state, scopeId, item.itemType, amount, item.itemId ?? null)
  return true
}

/** Gives what the player can take, like pickups on the ground. Hearts and rupees stop at the maximum, and an item that is already owned is left out. Returns what has changed. */
export function giveItems(state: PlayerState, scopeId: number, rewards: DialogItem[], items: ProjectItems): Received[] {
  return rewards.flatMap(({ amount, ...item }) => {
    if (item.itemType === 'equipment' && !canGrantItem(state, scopeId, item, amount, items)) return []
    return applyGrant(state, scopeId, item.itemType, amount, item.itemId ?? null) ?? []
  })
}

/**
 * Takes and gives everything, or changes nothing. The player must have each requested item before the exchange. What is
 * handed over makes room for the rewards, and several costs of the same item add up.
 */
export function exchangeItems(state: PlayerState, scopeId: number, requests: DialogRequest[], rewards: DialogItem[], items: ProjectItems): boolean {
  if (!requests.every((request) => ownedAmount(state, scopeId, request, items) >= request.amount)) return false
  const draft = new PlayerState()
  draft.inventory = structuredClone(state.inventory)
  draft.health = structuredClone(state.health)
  const succeeds = requests.every((request) => request.action === 'check' || takeItem(draft, scopeId, request, items))
    && rewards.every(({ amount, ...item }) => grantItem(draft, scopeId, item, amount, items))
  if (!succeeds) return false
  // The menu holds on to the inventory itself.
  Object.assign(state.inventory, draft.inventory)
  Object.assign(state.health, draft.health)
  return true
}

/** How many the player has. An item that was deleted from the project counts as none. */
function ownedAmount({ inventory }: PlayerState, scopeId: number, item: ItemRef, items: ProjectItems): number {
  const { itemType: kind, itemId = '' } = item
  if (kind === 'rupee') return inventory.rupees
  if (kind === 'small_key') return inventory.smallKeys[scopeId] ?? 0
  if (kind === 'custom') return inventory.customItems.get(itemId) ?? 0
  if (kind === 'equipment') return inventory.ownedItems.has(itemId) && items.some(({ id }) => id === itemId) ? 1 : 0
  return isGroupItem(kind) && ownedInGroups({ inventory }, kind)[scopeId] ? 1 : 0
}

function takeItem(state: PlayerState, scopeId: number, item: DialogItem, items: ProjectItems): boolean {
  const { inventory } = state
  const { itemType: kind, amount, itemId = '' } = item
  const rest = ownedAmount(state, scopeId, item, items) - amount
  if (rest < 0) return false
  if (kind === 'rupee') inventory.rupees = rest
  else if (kind === 'small_key') inventory.smallKeys[scopeId] = rest
  else if (kind === 'custom') inventory.customItems.set(itemId, rest)
  else if (kind === 'equipment') removeItem(inventory, itemId)
  else if (isGroupItem(kind)) ownedInGroups({ inventory }, kind)[scopeId] = false
  return true
}

/** Returns null if nothing has changed. */
function applyGrant(state: PlayerState, scopeId: number, itemType: string, amount: number, itemId: string | null): Received | null {
  const { health, inventory } = state
  const before = [inventory.rupees, health.currentHalfHearts, health.maxHalfHearts]
  const received = { kind: itemType, itemId }
  if (itemType === 'rupee') {
    state.addRupees(amount)
  } else if (itemType === 'heart') {
    state.heal(amount)
  } else if (itemType === 'heart_container') {
    state.health.maxHalfHearts = Math.min(MAX_HALF_HEARTS, state.health.maxHalfHearts + amount * 2)
    state.heal(amount * 2)
  } else if (itemType === 'small_key') {
    state.addSmallKey(scopeId, Math.ceil(amount))
    return received
  } else if (isGroupItem(itemType)) {
    const owned = ownedInGroups(state, itemType)
    if (owned[scopeId]) return null
    owned[scopeId] = true
    return received
  } else if (itemType === 'equipment') {
    if (!hasId(itemId) || inventory.ownedItems.has(itemId)) return null
    pickUpItem(inventory, itemId)
    return received
  } else if (itemType === 'custom') {
    if (!hasId(itemId)) return null
    const { customItems } = inventory
    customItems.set(itemId, (customItems.get(itemId) ?? 0) + amount)
    return received
  }
  const after = [inventory.rupees, health.currentHalfHearts, health.maxHalfHearts]
  return after.some((value, index) => value !== before[index]) ? received : null
}

export function tryUseInventoryItem(
  state: PlayerState,
  scopeId: number,
  itemType: string,
  amount: number,
  consume: boolean,
  itemId: string | null = null,
): boolean {
  const normalizedAmount = Math.max(1, amount || 1)
  if (itemType === 'rupee') {
    if (state.inventory.rupees < normalizedAmount) return false
    if (consume) state.inventory.rupees -= normalizedAmount
    return true
  }

  if (itemType === 'small_key') {
    const count = state.inventory.smallKeys[scopeId] ?? 0
    if (count < normalizedAmount) return false
    if (consume) {
      for (let index = 0; index < normalizedAmount; index += 1) state.useSmallKey(scopeId)
    }
    return true
  }

  if (isGroupItem(itemType)) {
    const owned = ownedInGroups(state, itemType)
    if (!owned[scopeId]) return false
    if (consume) owned[scopeId] = false
    return true
  }

  if (itemType === 'equipment') {
    if (!hasId(itemId) || !state.inventory.ownedItems.has(itemId)) return false
    if (consume) removeItem(state.inventory, itemId)
    return true
  }

  if (itemType === 'custom') {
    if (!hasId(itemId)) return false
    const { customItems } = state.inventory
    const count = customItems.get(itemId) ?? 0
    if (count < 1) return false
    if (consume) customItems.set(itemId, count - 1)
    return true
  }

  // The inventory does not track this item, so the player cannot have it.
  return false
}

/** An unfinished pickup or requirement has no ID. It gives nothing and is never met. */
function hasId(itemId: string | null | undefined): itemId is string {
  return Boolean(itemId?.trim())
}

type GroupItem = 'boss_key' | 'map' | 'compass'

/** Items that the player has once per map group. */
function isGroupItem(itemType: string): itemType is GroupItem {
  return itemType === 'boss_key' || itemType === 'map' || itemType === 'compass'
}

function ownedInGroups({ inventory }: Pick<PlayerState, 'inventory'>, item: GroupItem): Record<number, boolean> {
  if (item === 'map') return inventory.dungeonMaps
  return item === 'compass' ? inventory.compasses : inventory.bossKeys
}
