import type { DialogChoice, DialogRequest } from '../../model/dialog'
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

/** Takes and gives what belongs to the choice if all of its checks are met and all rewards fit. Otherwise nothing changes. */
export function tryChoice({ requires, cost, requests, rewards }: DialogChoice, { state, scopeId, items, reachedCheckpoints }: Run): boolean {
  const { itemId, checkpointId, minRupees } = requires ?? {}
  if (checkpointId != null && !reachedCheckpoints.has(checkpointId)) return false
  // Older dialogs store a single item and rupees in their own fields.
  const older: DialogRequest[] = [
    ...(itemId != null ? [{ itemType: 'equipment', itemId, amount: 1, action: 'check' as const }] : []),
    ...(minRupees ? [{ itemType: 'rupee', amount: minRupees, action: 'check' as const }] : []),
    ...(cost ? [{ itemType: 'rupee', amount: cost, action: 'handover' as const }] : []),
  ]
  return exchangeItems(state, scopeId, [...older, ...(requests ?? [])], rewards ?? [], items)
}
