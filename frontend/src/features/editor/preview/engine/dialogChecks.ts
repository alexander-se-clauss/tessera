import { allRequests, type DialogExchange } from '../../model/dialog'
import { itemKind } from '../../model/gameplayItems'
import { exchangeItems, type Received } from './inventory'
import type { PlayerState } from './PlayerState'

/** What the player has done and can own in the current run. */
type Run = {
  state: PlayerState
  /** Keys, maps and compasses belong to it. */
  scopeId: number
  /** The items that the project defines. An item that was deleted there is never owned. */
  items: ReadonlyArray<{ id: string }>
  /** The IDs of all checkpoints that were activated, not only of the one for respawning. */
  reachedCheckpoints: ReadonlySet<number>
}

/** Takes and gives what belongs to an answer or a step if all of its checks are met and all rewards fit, and returns what the player has received. Otherwise nothing changes, and it returns null. */
export function tryExchange(exchange: DialogExchange, { state, scopeId, items, reachedCheckpoints }: Run): Received[] | null {
  const checkpointId = exchange.requires?.checkpointId
  if (checkpointId != null && !reachedCheckpoints.has(checkpointId)) return null
  const rewards = exchange.rewards ?? []
  if (!exchangeItems(state, scopeId, allRequests(exchange), rewards, items)) return null
  return rewards.map((reward) => ({ kind: itemKind(reward, items), itemId: reward.itemId ?? null }))
}
