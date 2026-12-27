import { expect, it } from 'vitest'
import { makeEvent } from '../../../__tests__/harness/fixtures'
import type { MapEvent } from '../../../model/types'
import { createEngine, groupMap } from './harness/createEngine'

/** From (1, 1) on map 1 to (3, 1) on the given map. */
const bidirectional = (mapId: number, properties: MapEvent['properties'] = {}) => makeEvent(1, 1, 1, {
  properties: { activation: 'on_enter', destination: { mapId, x: 3, y: 1 }, bidirectional: true, ...properties },
})

type Options = { events?: MapEvent[]; otherEvents?: MapEvent[]; start?: number; spawn?: { x: number; y: number } }

function setup({ events = [], otherEvents = [], start = 1, spawn = { x: 0, y: 1 } }: Options) {
  const maps = [groupMap(1, 0, 0), groupMap(2, 1, 0, { mapGroupId: 9 })]
  const onStart = start === 1 ? events : otherEvents
  const game = createEngine({ map: maps[start - 1], maps, events: onStart, projectEvents: [...events, ...otherEvents], spawn })
  const respond = game.request.getMockImplementation()!
  game.request.mockImplementation(async (url, init) => {
    const list = url === '/api/maps/1/events' ? events : url === '/api/maps/2/events' ? otherEvents : null
    return list ? { ok: true, json: async () => structuredClone(list) } : respond(url, init)
  })
  const finishTrip = async () => {
    game.advance(0.02)
    await game.settle()
    game.advance(0.5)
  }
  return {
    ...game,
    finishTrip,
    walkTo: async (x: number, y: number) => {
      game.player.setCollisionPosition(x * 16, y * 16)
      await finishTrip()
    },
    place: () => [game.mapId(), game.player.tileX, game.player.tileY],
  }
}

it.each([1, 2])('TESS-439: a round trip to map %i does not bounce, and returns after leaving the tile', async (mapId) => {
  const { finishTrip, place, walkTo } = setup({ events: [bidirectional(mapId)] })
  await walkTo(1, 1)
  expect(place()).toEqual([mapId, 3, 1])
  await finishTrip()
  expect(place()).toEqual([mapId, 3, 1])
  await walkTo(3, 2)
  await walkTo(3, 1)
  expect(place()).toEqual([1, 1, 1])
  await finishTrip()
  expect(place()).toEqual([1, 1, 1])
  await walkTo(1, 2)
  await walkTo(1, 1)
  expect(place()).toEqual([mapId, 3, 1])
})

it('TESS-439: without the option, there is no way back', async () => {
  const { place, walkTo } = setup({ events: [bidirectional(2, { bidirectional: undefined })] })
  await walkTo(1, 1)
  await walkTo(3, 2)
  await walkTo(3, 1)
  expect(place()).toEqual([2, 3, 1])
})

it('TESS-439: the way back works before the map of the warp was loaded, but not at once for a run that starts on it', async () => {
  const { finishTrip, place, walkTo } = setup({ events: [bidirectional(2)], start: 2, spawn: { x: 3, y: 1 } })
  await finishTrip()
  expect(place()).toEqual([2, 3, 1])
  await walkTo(3, 2)
  await walkTo(3, 1)
  expect(place()).toEqual([1, 1, 1])
})

it('TESS-439: a respawn at the arrival tile does not start the way back', async () => {
  const { engine, finishTrip, place, walkTo } = setup({ events: [bidirectional(2)] })
  await walkTo(1, 1)
  await walkTo(3, 2)
  engine['hurt'](99)
  await finishTrip()
  expect(place()).toEqual([2, 3, 1])
})

it('TESS-439: with the action key, both directions need a press in front of the tile', async () => {
  const { finishTrip, place, player, tap, walkTo } = setup({ events: [bidirectional(1, { activation: 'on_interact' })] })
  const use = async () => {
    player.direction = 'right'
    tap('k')
    await finishTrip()
  }
  await use()
  expect(place()).toEqual([1, 3, 1])
  await walkTo(2, 1)
  expect(place()).toEqual([1, 2, 1])
  await use()
  expect(place()).toEqual([1, 1, 1])
})

it('TESS-439: "Only once" counts for each direction', async () => {
  const { place, walkTo } = setup({ events: [bidirectional(1, { oneTime: true })] })
  await walkTo(1, 1)
  await walkTo(3, 2)
  await walkTo(3, 1)
  expect(place()).toEqual([1, 1, 1])
  await walkTo(1, 2)
  await walkTo(1, 1)
  expect(place()).toEqual([1, 1, 1])
  await walkTo(3, 1)
  expect(place()).toEqual([1, 3, 1])
})

it('TESS-439: a checkpoint on the arrival tile still works, and so does the way back', async () => {
  const checkpoint = makeEvent(2, 3, 1, { mapId: 2, type: 'checkpoint', properties: { activation: 'on_enter' } })
  const { engine, finishTrip, place, walkTo } = setup({ events: [bidirectional(2)], otherEvents: [checkpoint] })
  await walkTo(1, 1)
  engine['update'](0.02)
  expect(engine['checkpoint']?.map.id).toBe(2)
  await walkTo(3, 2)
  await walkTo(3, 1)
  // The checkpoint takes the first step.
  await finishTrip()
  expect(place()).toEqual([1, 1, 1])
})

it.each(['on_enter', 'on_interact'])('TESS-439: a message on the arrival tile is read before the way back (%s)', async (activation) => {
  const message = makeEvent(2, 3, 1, { mapId: 2, type: 'message', properties: { activation, text: 'Hi' } })
  const { engine, finishTrip, place, player, tap, walkTo } = setup({ events: [bidirectional(2, { activation })], otherEvents: [message], start: 2 })
  await walkTo(activation === 'on_enter' ? 3 : 2, 1)
  if (activation === 'on_interact') {
    player.direction = 'right'
    tap('k')
    await finishTrip()
  }
  expect(engine['dialogue'].isOpen).toBe(true)
  expect(place()[0]).toBe(2)
  for (let i = 0; i < 3 && engine['dialogue'].isOpen; i++) {
    tap('k')
    engine['update'](0.02)
  }
  await finishTrip()
  expect(place()).toEqual([1, 1, 1])
})

it('TESS-439: a placed warp on the arrival tile keeps its own destination', async () => {
  const placed = makeEvent(2, 3, 1, { mapId: 2, properties: { activation: 'on_enter', destination: { mapId: 2, x: 0, y: 3 } } })
  const { place, walkTo } = setup({ events: [bidirectional(2)], otherEvents: [placed] })
  await walkTo(1, 1)
  await walkTo(3, 2)
  await walkTo(3, 1)
  expect(place()).toEqual([2, 0, 3])
})
