import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSaveQueue, type SaveQueueState } from '../saveQueue'

const KEEP = { keepOnFailure: true }

function setup() {
  const sent: { value: string; finish: () => void; fail: (error?: unknown) => void }[] = []
  let state: SaveQueueState<string> = { isSaving: false, failed: [] }
  const queue = createSaveQueue<string>({
    send: (value) => new Promise((resolve, reject) => { sent.push({ value, finish: resolve, fail: (error = 'retryable') => reject(error) }) }),
    isRetryable: (error) => error === 'retryable',
    onChange: (next) => { state = next },
  })
  const save = (key: number, value: string, options = KEEP) => {
    const promise = queue.save(key, value, options)
    promise.catch(() => {})
    return promise
  }
  return { queue, save, sent, state: () => state, values: () => sent.map((entry) => entry.value) }
}

const wait = (ms = 0) => vi.advanceTimersByTimeAsync(ms)

describe('createSaveQueue', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('sends only the newest version after the running save', async () => {
    const { queue, save, sent, state, values } = setup()
    void save(1, 'a')
    const b = save(1, 'b')
    const c = save(1, 'c')
    expect(values()).toEqual(['a'])
    expect(queue.pending(1)).toBe('c')
    expect(state().isSaving).toBe(true)

    sent[0].finish()
    await wait()
    expect(values()).toEqual(['a', 'c'])

    sent[1].finish()
    await Promise.all([b, c])
    expect(queue.isEmpty()).toBe(true)
    expect(state()).toEqual({ isSaving: false, failed: [] })
  })

  it('does not make different keys wait for each other', () => {
    const { save, values } = setup()
    void save(1, 'a')
    void save(2, 'b')
    expect(values()).toEqual(['a', 'b'])
  })

  it('repeats a failed save with an increasing delay and reports it until one succeeds', async () => {
    const { queue, save, sent, state, values } = setup()
    const a = save(1, 'a')
    sent[0].fail()
    await expect(a).rejects.toBe('retryable')
    expect(state()).toEqual({ isSaving: false, failed: ['a'] })

    await wait(1999)
    expect(values()).toHaveLength(1)
    await wait(1)
    expect(values()).toEqual(['a', 'a'])
    expect(state()).toEqual({ isSaving: true, failed: ['a'] })

    sent[1].fail()
    await wait(3999)
    expect(values()).toHaveLength(2)
    await wait(1)
    expect(values()).toHaveLength(3)

    sent[2].finish()
    await wait(100_000)
    expect(values()).toHaveLength(3)
    expect(state()).toEqual({ isSaving: false, failed: [] })
    expect(queue.isEmpty()).toBe(true)
  })

  it('keeps a version that cannot be retried until a newer one is saved', async () => {
    const { queue, save, sent, state, values } = setup()
    void save(1, 'a')
    sent[0].fail('permanent')
    await wait(100_000)
    expect(values()).toEqual(['a'])
    expect(queue.pending(1)).toBe('a')

    void save(1, 'b')
    sent[1].finish()
    await wait()
    expect(state().failed).toEqual([])
  })

  it('sends a newer version instead of the retry', async () => {
    const { save, sent, values } = setup()
    void save(1, 'a')
    sent[0].fail()
    await wait()
    void save(1, 'b')
    sent[1].finish()
    await wait(100_000)
    expect(values()).toEqual(['a', 'b'])
  })

  it('forgets a failed version without `keepOnFailure`', async () => {
    const { queue, save, sent, state, values } = setup()
    void save(1, 'a', { keepOnFailure: false })
    sent[0].fail()
    await wait(100_000)
    expect(values()).toEqual(['a'])
    expect(queue.isEmpty()).toBe(true)
    expect(state().failed).toEqual([])
  })

  it('does not send a dropped version', async () => {
    const { queue, save, sent, state, values } = setup()
    void save(1, 'a')
    void save(1, 'b')
    queue.drop(1)
    sent[0].fail()
    await wait(100_000)
    expect(values()).toEqual(['a'])
    expect(state()).toEqual({ isSaving: false, failed: [] })
  })

  it('retries at once on request, and not on its own when retries are off', async () => {
    const { queue, save, sent, values } = setup()
    void save(1, 'a')
    sent[0].fail()
    await wait()
    queue.setRetrying(false)
    await wait(100_000)
    expect(values()).toHaveLength(1)
    queue.retry()
    expect(values()).toHaveLength(2)
    sent[1].fail()
    await queue.settled()
    await wait(100_000)
    expect(values()).toHaveLength(2)
  })

  it('drops only the matching versions', async () => {
    const { queue, save, sent, state } = setup()
    void save(1, 'a')
    void save(2, 'b')
    sent.forEach((entry) => entry.fail('rejected'))
    await wait()
    queue.dropAll((value) => value === 'a')
    expect(state().failed).toEqual(['b'])
    queue.dropAll()
    expect(queue.isEmpty()).toBe(true)
  })

  it('finishes with one more attempt, but does not wait longer than the timeout', async () => {
    const { queue, save, sent, values } = setup()
    void save(1, 'a')
    sent[0].fail('rejected')
    await wait()
    let isFinished = false
    void queue.finish(5000).then(() => { isFinished = true })
    expect(values()).toEqual(['a', 'a'])
    await wait(4999)
    expect(isFinished).toBe(false)
    await wait(1)
    expect(isFinished).toBe(true)
    expect(queue.pending(1)).toBe('a')

    queue.dropAll()
    expect(queue.isEmpty()).toBe(true)
  })
})
