import { allRequests, type DialogExchange } from '../../model/dialog'
import { exchangeItems } from './inventory'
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

/** Takes and gives what belongs to an answer or a step if all of its checks are met and all rewards fit. Otherwise nothing changes. */
export function tryExchange(exchange: DialogExchange, { state, scopeId, items, reachedCheckpoints }: Run): boolean {
  const checkpointId = exchange.requires?.checkpointId
  if (checkpointId != null && !reachedCheckpoints.has(checkpointId)) return false
  return exchangeItems(state, scopeId, allRequests(exchange), exchange.rewards ?? [], items)
}
