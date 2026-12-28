import type { DialogItem } from '../model/dialog'
import type { Item } from '../model/equipment'
import { GAMEPLAY_ITEM_OPTIONS, itemKind } from '../model/gameplayItems'

/** What the player receives, such as "Receives 5 × Rupee, Sword". */
export function rewardText(rewards: DialogItem[], projectItems: Item[]): string {
  return `Receives ${rewards.map((reward) => itemText(reward, projectItems)).join(', ')}`
}

function itemText(item: DialogItem, projectItems: Item[]): string {
  const kind = itemKind(item, projectItems)
  const label = GAMEPLAY_ITEM_OPTIONS.find(({ value }) => value === kind)?.label ?? 'Unknown item'
  const name = kind === 'equipment' ? projectItems.find(({ id }) => id === item.itemId)?.name ?? 'missing item'
    : kind === 'custom' ? item.itemId || 'quest item' : label
  return item.amount === 1 ? name : `${item.amount} × ${name}`
}
