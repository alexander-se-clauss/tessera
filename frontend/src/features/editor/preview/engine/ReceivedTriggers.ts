import { isComplete } from './completion'

/** The triggers that listeners have received while they wait for others. */
export class ReceivedTriggers<Listener extends object> {
  private readonly received = new WeakMap<Listener, Set<string>>()

  /**
   * Whether the listener now has all the triggers that it waits for. A complete set is used up at once, whatever the
   * reaction is. The next one needs all triggers again.
   */
  receive(listener: Listener, awaitedIds: string[], triggerId: string): boolean {
    if (!awaitedIds.includes(triggerId)) return false
    const received = (this.received.get(listener) ?? new Set()).add(triggerId)
    const isReady = isComplete(awaitedIds, (id) => received.has(id))
    if (isReady) this.received.delete(listener)
    else this.received.set(listener, received)
    return isReady
  }

  forget(listener: Listener): void {
    this.received.delete(listener)
  }
}
