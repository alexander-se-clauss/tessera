import { allRequests, type DialogExchange, type DialogItem, type DialogRequest } from '../model/dialog'
import type { Item } from '../model/equipment'
import { GAMEPLAY_ITEM_OPTIONS, itemKind } from '../model/gameplayItems'

/** A piece of a text, and what it names if there is a picture for it. */
export type TextPart = { text: string; item?: DialogItem; isCheckpoint?: true }

/** What the player receives, such as "Receives 5 × Rupee, Sword". */
export const rewardText = (rewards: DialogItem[], projectItems: Item[]): TextPart[] => list('Receives', rewards.map((reward) => itemPart(reward, projectItems)))

/** What the player must have and gives, such as "Must have Small key · Gives 5 × Rupee". */
export function conditionText(exchange: DialogExchange, projectItems: Item[]): TextPart[] {
  const parts = (action: DialogRequest['action']) => allRequests(exchange).filter((request) => request.action === action).map((request) => itemPart(request, projectItems))
  const checks = [...parts('check'), ...(exchange.requires?.checkpointId != null ? [{ text: 'a checkpoint', isCheckpoint: true as const }] : [])]
  const payments = parts('handover')
  return [
    ...(checks.length > 0 ? list('Must have', checks) : []),
    ...(checks.length > 0 && payments.length > 0 ? [{ text: ' · ' }] : []),
    ...(payments.length > 0 ? list('Gives', payments) : []),
  ]
}

function list(verb: string, parts: TextPart[]): TextPart[] {
  return [{ text: `${verb} ` }, ...parts.flatMap((part, index) => (index === 0 ? [part] : [{ text: ', ' }, part]))]
}

function itemPart(item: DialogItem, projectItems: Item[]): TextPart {
  const kind = itemKind(item, projectItems)
  const label = GAMEPLAY_ITEM_OPTIONS.find(({ value }) => value === kind)?.label ?? 'Unknown item'
  const name = kind === 'equipment' ? projectItems.find(({ id }) => id === item.itemId)?.name ?? 'missing item'
    : kind === 'custom' ? item.itemId || 'quest item' : label
  return { text: item.amount === 1 ? name : `${item.amount} × ${name}`, item }
}
