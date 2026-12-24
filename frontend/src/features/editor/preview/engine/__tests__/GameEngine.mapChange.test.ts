import { expect, it, vi } from 'vitest'
import { createEngine, groupMap } from './harness/createEngine'

const SIZE = { width: 4, height: 4 }

function setup() {
  const maps = [groupMap(1, 0, 0, SIZE), groupMap(2, 1, 0, SIZE)]
  const onMapChange = vi.fn()
  const game = createEngine({ map: maps[0], maps, spawn: { x: 3, y: 0 }, api: { onMapChange } })
  return {
    ...game,
    changes: () => onMapChange.mock.calls.map(([map]) => map.name),
    cross: async (key: string) => {
      game.press(key)
      game.advance(0.02)
      await game.settle()
      game.release(key)
    },
  }
}

it('reports each map when the slide is complete', async () => {
  const { cross, advance, changes } = setup()
  await cross('d')
  advance(0.2)
  expect(changes()).toEqual([])
  advance(0.2)
  expect(changes()).toEqual(['Map 2'])
  await cross('a')
  advance(0.4)
  expect(changes()).toEqual(['Map 2', 'Map 1'])
})

it.each([
  ['the server rejects the request', async () => ({ ok: false, json: async () => undefined })],
  ['the request fails', async () => { throw new Error('offline') }],
])('reports nothing when %s', async (_name, response) => {
  const { cross, advance, changes, request, mapId } = setup()
  request.mockImplementation(response)
  await cross('d')
  advance(0.5)
  expect([changes(), mapId()]).toEqual([[], 1])
})
