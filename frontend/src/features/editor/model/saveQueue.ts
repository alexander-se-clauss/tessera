type Entry<T> = {
  /** The newest version that was handed in. */
  latest: T
  running: Promise<void>
  /** The save that starts after the running one. */
  next: Promise<void> | null
}

/** Runs at most one save per key at a time. While it runs, only the newest version waits. */
export function createSaveQueue<T>(send: (value: T) => Promise<void>) {
  const entries = new Map<number, Entry<T>>()

  const start = (key: number, entry: Entry<T>) => {
    entry.next = null
    entry.running = send(entry.latest).finally(() => {
      if (!entry.next) entries.delete(key)
    })
    return entry.running
  }

  return {
    /** Settles when this version, or a newer one that replaced it, was sent. */
    save(key: number, value: T): Promise<void> {
      const entry = entries.get(key)
      if (!entry) {
        const created: Entry<T> = { latest: value, running: Promise.resolve(), next: null }
        entries.set(key, created)
        return start(key, created)
      }
      entry.latest = value
      const startNext = () => start(key, entry)
      entry.next ??= entry.running.then(startNext, startNext)
      return entry.next
    },
    /** The newest version that is being saved or waits for it. */
    pending: (key: number): T | undefined => entries.get(key)?.latest,
    isEmpty: () => entries.size === 0,
    /** Resolves when nothing is running or waiting anymore, also after failed saves. */
    async settled(): Promise<void> {
      while (entries.size > 0) {
        await Promise.allSettled([...entries.values()].map((entry) => entry.next ?? entry.running))
      }
    },
  }
}
