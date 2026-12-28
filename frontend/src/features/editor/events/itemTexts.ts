import { allRequests, type DialogExchange, type DialogItem, type DialogRequest } from '../model/dialog'
import type { Item } from '../model/equipment'
import { GAMEPLAY_ITEM_OPTIONS, itemKind } from '../model/gameplayItems'

/** What the player receives, such as "Receives 5 × Rupee, Sword". */
export function rewardText(rewards: DialogItem[], projectItems: Item[]): string {
  return `Receives ${rewards.map((reward) => itemText(reward, projectItems)).join(', ')}`
}

/** What the player must have and gives, such as "Must have Small key · Gives 5 × Rupee". */
export function conditionText(exchange: DialogExchange, projectItems: Item[]): string {
  const texts = (action: DialogRequest['action']) => allRequests(exchange).filter((request) => request.action === action).map((request) => itemText(request, projectItems))
  const checks = [...texts('check'), ...(exchange.requires?.checkpointId != null ? ['a checkpoint'] : [])]
  const payments = texts('handover')
  return [checks.length > 0 && `Must have ${checks.join(', ')}`, payments.length > 0 && `Gives ${payments.join(', ')}`].filter(Boolean).join(' · ')
}

function itemText(item: DialogItem, projectItems: Item[]): string {
  const kind = itemKind(item, projectItems)
  const label = GAMEPLAY_ITEM_OPTIONS.find(({ value }) => value === kind)?.label ?? 'Unknown item'
  const name = kind === 'equipment' ? projectItems.find(({ id }) => id === item.itemId)?.name ?? 'missing item'
    : kind === 'custom' ? item.itemId || 'quest item' : label
  return item.amount === 1 ? name : `${item.amount} × ${name}`
}
