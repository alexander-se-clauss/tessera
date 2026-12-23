import { describe, expect, it } from 'vitest'
import { createSaveQueue } from '../saveQueue'

function setup() {
  const sent: { value: string; finish: () => void; fail: () => void }[] = []
  const queue = createSaveQueue<string>((value) => new Promise((resolve, reject) => {
    sent.push({ value, finish: resolve, fail: () => reject(new Error(value)) })
  }))
  const settle = () => new Promise((resolve) => setTimeout(resolve))
  return { queue, sent, settle, values: () => sent.map((save) => save.value) }
}

describe('createSaveQueue', () => {
  it('sends only the newest version after the running save', async () => {
    const { queue, sent, settle, values } = setup()
    void queue.save(1, 'a')
    const b = queue.save(1, 'b')
    const c = queue.save(1, 'c')
    expect(values()).toEqual(['a'])
    expect(queue.pending(1)).toBe('c')

    sent[0].finish()
    await settle()
    expect(values()).toEqual(['a', 'c'])

    sent[1].finish()
    await Promise.all([b, c])
    expect(queue.pending(1)).toBeUndefined()
  })

  it('does not make different keys wait for each other', () => {
    const { queue, values } = setup()
    void queue.save(1, 'a')
    void queue.save(2, 'b')
    expect(values()).toEqual(['a', 'b'])
  })

  it('goes on after a failed save', async () => {
    const { queue, sent, settle, values } = setup()
    const a = queue.save(1, 'a')
    const b = queue.save(1, 'b')
    sent[0].fail()
    await expect(a).rejects.toThrow('a')
    await settle()
    expect(values()).toEqual(['a', 'b'])
    sent[1].fail()
    await expect(b).rejects.toThrow('b')
    expect(queue.pending(1)).toBeUndefined()
  })
})
