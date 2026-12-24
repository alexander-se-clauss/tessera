type Entry<T> = {
  /** The newest version that was handed in. */
  latest: T
  keepOnFailure: boolean
  running: Promise<void> | null
  /** The save that starts after the running one. */
  next: Promise<void> | null
  /** Failed saves since the last successful one. */
  failures: number
  lastError?: unknown
  retryTimer?: ReturnType<typeof setTimeout>
}

export type SaveQueueState<T> = {
  isSaving: boolean
  /** Versions whose last save failed. They stay here until a save succeeds. */
  failed: T[]
}

type SaveQueueOptions<T> = {
  send: (value: T) => Promise<void>
  /** Whether a failed save is repeated without a new change. */
  isRetryable: (error: unknown, value: T) => boolean
  onChange: (state: SaveQueueState<T>) => void
}

export const errorStatus = (error: unknown) => (error as { status?: unknown } | null)?.status

/** The server rejects the same request again on 4xx. Everything else, like a lost connection, can be temporary. */
export function isTemporaryError(error: unknown) {
  const status = errorStatus(error)
  return !(typeof status === 'number' && status >= 400 && status < 500)
}

const FIRST_RETRY_MS = 2000
const LONGEST_RETRY_MS = 60_000

/** Runs at most one save per key at a time. While it runs, only the newest version waits. */
export function createSaveQueue<T>({ send, isRetryable, onChange }: SaveQueueOptions<T>) {
  const entries = new Map<number, Entry<T>>()
  let isRetrying = true

  const all = () => [...entries.values()]
  const isActive = (entry: Entry<T>) => entry.running !== null || entry.next !== null
  const notify = () => onChange({
    isSaving: all().some(isActive),
    failed: all().filter((entry) => entry.failures > 0).map((entry) => entry.latest),
  })

  const run = async (key: number, entry: Entry<T>) => {
    // A newer version can change the entry while this one is sent.
    const { keepOnFailure, latest } = entry
    let isDone = !keepOnFailure
    try {
      await send(latest)
      entry.failures = 0
      isDone = true
    } catch (error) {
      if (keepOnFailure) {
        entry.failures += 1
        entry.lastError = error
        if (isRetrying && !entry.next && entries.get(key) === entry && isRetryable(error, latest)) {
          const delay = Math.min(FIRST_RETRY_MS * 2 ** (entry.failures - 1), LONGEST_RETRY_MS)
          entry.retryTimer = setTimeout(() => void start(key, entry).catch(() => {}), delay)
        }
      }
      throw error
    } finally {
      entry.running = null
      if (isDone && !entry.next && entries.get(key) === entry) entries.delete(key)
      notify()
    }
  }

  const start = (key: number, entry: Entry<T>) => {
    clearTimeout(entry.retryTimer)
    entry.next = null
    entry.running = run(key, entry)
    notify()
    return entry.running
  }

  const drop = (key: number) => {
    clearTimeout(entries.get(key)?.retryTimer)
    entries.delete(key)
    notify()
  }

  /** Resolves when no save is running or waiting for a running one, also after failed saves. */
  const settled = async () => {
    while (all().some(isActive)) {
      await Promise.allSettled(all().map((entry) => entry.next ?? entry.running))
    }
  }

  /** Sends all failed versions again at once. */
  const retry = () => {
    for (const [key, entry] of entries) {
      if (!isActive(entry)) void start(key, entry).catch(() => {})
    }
  }

  const dropAll = (matches: (value: T) => boolean = () => true) => {
    for (const [key, entry] of [...entries]) if (matches(entry.latest)) drop(key)
  }

  return {
    /**
     * Settles when this version, or a newer one that replaced it, was sent.
     * With `keepOnFailure`, a failed version stays in the queue and is sent again later.
     */
    save(key: number, value: T, { keepOnFailure }: { keepOnFailure: boolean }): Promise<void> {
      let entry = entries.get(key)
      if (!entry) {
        entry = { latest: value, keepOnFailure, running: null, next: null, failures: 0 }
        entries.set(key, entry)
      }
      entry.latest = value
      entry.keepOnFailure = keepOnFailure
      if (entry.next) return entry.next
      if (!entry.running) return start(key, entry)

      const current = entry
      const startNext = () => (entries.get(key) === current ? start(key, current) : undefined)
      entry.next = entry.running.then(startNext, startNext)
      return entry.next
    },
    /** The newest version that is not stored yet: it is being saved, waits for it, or could not be saved. */
    pending: (key: number): T | undefined => entries.get(key)?.latest,
    isEmpty: () => entries.size === 0,
    /** The failed versions whose last error matches. */
    failedWith: (matches: (error: unknown) => boolean): T[] => (
      all().filter((entry) => entry.failures > 0 && matches(entry.lastError)).map((entry) => entry.latest)
    ),
    settled,
    retry,
    /**
     * Sends everything again and waits for it, but not longer than the timeout.
     * Then drops what could not be saved, unless `keepAll` returns true.
     */
    async finish(timeoutMs: number, keepAll: () => boolean = () => false): Promise<void> {
      retry()
      let timeout: ReturnType<typeof setTimeout> | undefined
      await Promise.race([settled(), new Promise((resolve) => { timeout = setTimeout(resolve, timeoutMs) })])
      clearTimeout(timeout)
      if (!keepAll()) dropAll()
    },
    /** Turns the automatic retries on or off. */
    setRetrying(enabled: boolean) {
      isRetrying = enabled
      if (!enabled) all().forEach((entry) => clearTimeout(entry.retryTimer))
    },
    /** Forgets a version that must not be sent anymore. A running request is not cancelled. */
    drop,
    /** Forgets all versions, or only the matching ones. */
    dropAll,
  }
}
