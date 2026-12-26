export type GameplayItemType =
  | 'rupee'
  | 'heart'
  | 'small_key'
  | 'boss_key'
  | 'heart_container'
  | 'equipment'
  | 'map'
  | 'compass'
  | 'custom'

export const GAMEPLAY_ITEM_OPTIONS: Array<{ value: GameplayItemType; label: string; hasAmount: boolean }> = [
  { value: 'rupee', label: 'Rupee', hasAmount: true },
  { value: 'heart', label: 'Heart', hasAmount: true },
  { value: 'small_key', label: 'Small key', hasAmount: true },
  { value: 'boss_key', label: 'Boss key', hasAmount: false },
  { value: 'heart_container', label: 'Heart container', hasAmount: true },
  { value: 'equipment', label: 'Item', hasAmount: false },
  { value: 'map', label: 'Dungeon map', hasAmount: false },
  { value: 'compass', label: 'Compass', hasAmount: false },
  { value: 'custom', label: 'Quest item (counted)', hasAmount: false },
]

/** An item as it is saved in loot and requirements. Only items of the project and quest items have an ID. */
export type ItemRef = { itemType: string; itemId?: string }

/**
 * Older maps can have an item of the project as "custom". The editor and the game treat it as this item,
 * so that it gets into the inventory. Every other "custom" item is only counted.
 */
export function itemKind({ itemType, itemId }: ItemRef, projectItems: ReadonlyArray<{ id: string }>): string {
  return itemType === 'custom' && projectItems.some(({ id }) => id === itemId) ? 'equipment' : itemType
}

export function itemHasAmount(itemType: string | undefined | null): boolean {
  return GAMEPLAY_ITEM_OPTIONS.find((option) => option.value === itemType)?.hasAmount ?? false
}
