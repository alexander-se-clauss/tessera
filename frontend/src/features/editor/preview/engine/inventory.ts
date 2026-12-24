import type { PlayerState } from './PlayerState'
import type { LoadedMap } from './types'

export function inventoryScopeId(map: Pick<LoadedMap, 'mapGroupId' | 'id'>): number {
  return map.mapGroupId ?? -map.id
}

export function addInventoryItem(
  state: PlayerState,
  scopeId: number,
  itemType: string | undefined,
  amount: number,
  itemId: string | null = null,
): void {
  const normalizedType = normalizeItemType(itemType)
  const normalizedAmount = Math.max(1, amount || 1)
  if (normalizedType === 'rupee') {
    state.addRupees(normalizedAmount)
  } else if (normalizedType === 'heart') {
    state.heal(normalizedAmount)
  } else if (normalizedType === 'heart_container') {
    state.health.maxHalfHearts += normalizedAmount * 2
    state.heal(normalizedAmount * 2)
  } else if (normalizedType === 'small_key') {
    for (let index = 0; index < normalizedAmount; index += 1) state.addSmallKey(scopeId)
  } else if (normalizedType === 'boss_key') {
    state.inventory.bossKeys[scopeId] = true
  } else if (normalizedType === 'equipment') {
    state.inventory.equipment[0] = itemId || 'equipment'
  }
}

export function tryUseInventoryItem(
  state: PlayerState,
  scopeId: number,
  itemType: string,
  amount: number,
  consume: boolean,
  itemId: string | null = null,
): boolean {
  const normalizedType = normalizeItemType(itemType)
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

  if (normalizedType === 'boss_key') {
    if (!state.inventory.bossKeys[scopeId]) return false
    if (consume) state.inventory.bossKeys[scopeId] = false
    return true
  }

  if (normalizedType === 'equipment') {
    const slot = state.inventory.equipment.indexOf(itemId || 'equipment')
    if (slot < 0) return false
    if (consume) state.inventory.equipment[slot] = null
    return true
  }

  // The inventory does not track this item, so the player cannot have it.
  return false
}

function normalizeItemType(itemType: string | undefined | null): string {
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
