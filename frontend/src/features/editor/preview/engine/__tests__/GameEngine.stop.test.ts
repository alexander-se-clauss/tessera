import { expect, it, vi } from 'vitest'
import { createEngine, groupMap } from './harness/createEngine'

/** A crossing to the east. Every step of a request waits until `next` is called. */
function setup() {
  const maps = [groupMap(1, 0, 0, { width: 2, height: 2 }), groupMap(2, 1, 0, { width: 2, height: 2 })]
  const game = createEngine({ map: maps[0], maps, spawn: { x: 1, y: 0 } })
  const answer = game.request.getMockImplementation()!
  const waiting: Array<() => void> = []
  const wait = () => new Promise<void>((resolve) => { waiting.push(resolve) })
  // Ignores the signal, like a response that arrives in the same moment.
  game.request.mockImplementation(async (url, init) => {
    await wait()
    const response = await answer(url, init)
    return { ok: true, json: async () => { await wait(); return response.json() } }
  })
  const createElement = vi.spyOn(document, 'createElement')
  game.press('d')
  game.advance(0.02)
  createElement.mockClear()
  const loader = game.engine['mapLoader']
  return {
    ...game,
    createElement,
    next: async () => { waiting.shift()?.(); await game.settle() },
    cached: () => [loader['neighborCache'].size, loader['mapCache'].size, loader['eventCache'].size],
  }
}

it.each([
  ['the neighbor request', 0, 1, [0, 1, 1]],
  ['the neighbor content', 1, 1, [0, 1, 1]],
  ['the map request', 2, 2, [1, 1, 1]],
  ['the map content', 3, 2, [1, 1, 1]],
  ['the event request', 4, 3, [1, 1, 1]],
  ['the event content', 5, 3, [1, 1, 1]],
])('does nothing more when it is stopped during %s', async (_name, steps, requests, cached) => {
  const { engine, request, createElement, next, cached: caches } = setup()
  for (let step = 0; step < steps; step += 1) await next()
  expect(request).toHaveBeenCalledTimes(requests)

  engine.stop()
  expect(request.mock.calls.at(-1)?.[1]?.signal?.aborted).toBe(true)
  for (let step = 0; step < 6; step += 1) await next()

  expect(request).toHaveBeenCalledTimes(requests)
  expect(caches()).toEqual(cached)
  expect(createElement).not.toHaveBeenCalled()
  expect(engine['activeTransition']).toBeNull()
  // Vitest fails the run if a rejection is not handled.
})

it('crosses to the next map when it is not stopped', async () => {
  const { next, advance, mapId } = setup()
  for (let step = 0; step < 6; step += 1) await next()
  advance(0.5)
  expect(mapId()).toBe(2)
})
