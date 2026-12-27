import type { DialogChoice } from '../../model/dialog'
import type { PlayerState } from './PlayerState'

/** What the player has done and can own in the current run. */
type Run = {
  state: PlayerState
  /** The items that the project defines. An item that was deleted there is never owned. */
  items: ReadonlyArray<{ id: string }>
  /** The IDs of all checkpoints that were activated, not only of the one for respawning. */
  reachedCheckpoints: ReadonlySet<number>
}

/** Pays for the choice if all of its checks are met. Otherwise nothing changes. Required items stay with the player. */
export function tryChoice({ requires, cost }: DialogChoice, { state: { inventory }, items, reachedCheckpoints }: Run): boolean {
  const { itemId, checkpointId, minRupees } = requires ?? {}
  if (itemId != null && !(inventory.ownedItems.has(itemId) && items.some(({ id }) => id === itemId))) return false
  if (checkpointId != null && !reachedCheckpoints.has(checkpointId)) return false
  if (inventory.rupees < (minRupees ?? 0) || inventory.rupees < (cost ?? 0)) return false
  inventory.rupees -= cost ?? 0
  return true
}
