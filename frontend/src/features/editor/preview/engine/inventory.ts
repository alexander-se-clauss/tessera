import type { DialogItem, DialogRequest } from '../../model/dialog'
import { type ItemRef, itemKind } from '../../model/gameplayItems'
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
  projectItems: ProjectItems = [],
): Received | null {
  const normalizedType = itemKind({ itemType: normalizeItemType(itemType), itemId: itemId ?? undefined }, projectItems)
  // Legacy pickups count custom items individually, even with a stored amount.
  return applyGrant(state, scopeId, normalizedType, normalizedType === 'custom' ? 1 : Math.max(1, amount || 1), itemId)
}

/** Check the entire quantity against the current state without reserving it. */
export function canGrantItem(state: PlayerState, scopeId: number, item: ItemRef, amount: number, items: ProjectItems): boolean {
  if (!Number.isSafeInteger(amount) || amount < 1) return false
  const kind = itemKind(item, items)
  const { itemId } = item
  const { health, inventory } = state
  if (kind === 'equipment' || kind === 'custom') {
    if (!itemId?.trim()) return false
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
  applyGrant(state, scopeId, itemKind(item, items), amount, item.itemId ?? null)
  return true
}

/** Gives what the player can take, like pickups on the ground. Hearts and rupees stop at the maximum, and an item that is already owned is left out. Returns what has changed. */
export function giveItems(state: PlayerState, scopeId: number, rewards: DialogItem[], items: ProjectItems): Received[] {
  return rewards.flatMap(({ amount, ...item }) => {
    const kind = itemKind(item, items)
    if (kind === 'equipment' && !canGrantItem(state, scopeId, item, amount, items)) return []
    return applyGrant(state, scopeId, kind, amount, item.itemId ?? null) ?? []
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
  const kind = itemKind(item, items)
  const { itemId = '' } = item
  if (kind === 'rupee') return inventory.rupees
  if (kind === 'small_key') return inventory.smallKeys[scopeId] ?? 0
  if (kind === 'custom') return inventory.customItems.get(itemId) ?? 0
  if (kind === 'equipment') return inventory.ownedItems.has(itemId) && items.some(({ id }) => id === itemId) ? 1 : 0
  return isGroupItem(kind) && ownedInGroups({ inventory }, kind)[scopeId] ? 1 : 0
}

function takeItem(state: PlayerState, scopeId: number, item: DialogItem, items: ProjectItems): boolean {
  const { inventory } = state
  const { amount, itemId = '' } = item
  const rest = ownedAmount(state, scopeId, item, items) - amount
  if (rest < 0) return false
  const kind = itemKind(item, items)
  if (kind === 'rupee') inventory.rupees = rest
  else if (kind === 'small_key') inventory.smallKeys[scopeId] = rest
  else if (kind === 'custom') inventory.customItems.set(itemId, rest)
  else if (kind === 'equipment') removeItem(inventory, itemId)
  else if (isGroupItem(kind)) ownedInGroups({ inventory }, kind)[scopeId] = false
  return true
}

/** Returns null if nothing has changed. */
function applyGrant(state: PlayerState, scopeId: number, normalizedType: string, normalizedAmount: number, itemId: string | null): Received | null {
  const { health, inventory } = state
  const before = [inventory.rupees, health.currentHalfHearts, health.maxHalfHearts]
  const received = { kind: normalizedType, itemId }
  if (normalizedType === 'rupee') {
    state.addRupees(normalizedAmount)
  } else if (normalizedType === 'heart') {
    state.heal(normalizedAmount)
  } else if (normalizedType === 'heart_container') {
    state.health.maxHalfHearts = Math.min(MAX_HALF_HEARTS, state.health.maxHalfHearts + normalizedAmount * 2)
    state.heal(normalizedAmount * 2)
  } else if (normalizedType === 'small_key') {
    state.addSmallKey(scopeId, Math.ceil(normalizedAmount))
    return received
  } else if (isGroupItem(normalizedType)) {
    const owned = ownedInGroups(state, normalizedType)
    if (owned[scopeId]) return null
    owned[scopeId] = true
    return received
  } else if (normalizedType === 'equipment') {
    if (inventory.ownedItems.has(itemId || 'equipment')) return null
    pickUpItem(inventory, itemId || 'equipment')
    return received
  } else if (normalizedType === 'custom') {
    const { customItems } = inventory
    customItems.set(itemId || 'custom', (customItems.get(itemId || 'custom') ?? 0) + normalizedAmount)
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
  projectItems: ProjectItems = [],
): boolean {
  const normalizedType = itemKind({ itemType: normalizeItemType(itemType), itemId: itemId ?? undefined }, projectItems)
  const normalizedAmount = Math.max(1, amount || 1)
  if (normalizedType === 'rupee') {
    if (state.inventory.rupees < normalizedAmount) return false
    if (consume) state.inventory.rupees -= normalizedAmount
    return true
  }

  if (normalizedType === 'small_key') {
    const count = state.inventory.smallKeys[scopeId] ?? 0
    if (count < normalizedAmount) return false
    if (consume) {
      for (let index = 0; index < normalizedAmount; index += 1) state.useSmallKey(scopeId)
    }
    return true
  }

  if (isGroupItem(normalizedType)) {
    const owned = ownedInGroups(state, normalizedType)
    if (!owned[scopeId]) return false
    if (consume) owned[scopeId] = false
    return true
  }

  if (normalizedType === 'equipment') {
    if (!state.inventory.ownedItems.has(itemId || 'equipment')) return false
    if (consume) removeItem(state.inventory, itemId || 'equipment')
    return true
  }

  if (normalizedType === 'custom') {
    const { customItems } = state.inventory
    const count = customItems.get(itemId || 'custom') ?? 0
    if (count < 1) return false
    if (consume) customItems.set(itemId || 'custom', count - 1)
    return true
  }

  // The inventory does not track this item, so the player cannot have it.
  return false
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

/** Older maps can have other names. */
export function normalizeItemType(itemType: string | undefined | null): string {
  const normalized = String(itemType ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')

  if (normalized === 'key' || normalized === 'smallkey' || normalized === 'dungeon_key') return 'small_key'
  if (normalized === 'bosskey') return 'boss_key'
  if (normalized === 'rubie' || normalized === 'rupees') return 'rupee'
  if (normalized === 'heart_piece' || normalized === 'heartpiece') return 'heart'
  return normalized
}
