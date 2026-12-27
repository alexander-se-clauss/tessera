import { expect, it, vi } from 'vitest'
import { makeEvent, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import { createEngine, groupMap } from './harness/createEngine'

const portal = (mapId: number, x = 2) => makeEvent(1, 1, 1, {
  properties: { activation: 'on_enter', destination: { mapId, x, y: 1 } },
})

function setup(mapId = 2, group = 9, x = 2, oneTime = false) {
  const block = makeObject('block', 'crate', 0, 0)
  const map = groupMap(1, 0, 0, { objects: [
    { ...block, properties: { ...block.properties, resetBehavior: 'on_group_exit' } },
    { ...block, id: 'room', y: 2, properties: { ...block.properties, resetBehavior: 'on_room_exit' } },
  ] })
  const other = groupMap(2, 1, 0, { mapGroupId: group })
  const onMapChange = vi.fn()
  const event = portal(mapId, x)
  event.properties.oneTime = oneTime
  const game = createEngine({ map, maps: [map, other], events: [event],
    objectTypes: [makeObjectType('crate', 'crate', 0)], api: { onMapChange } })
  game.find('block').x = 3
  game.find('room').x = 3
  game.player.setCollisionPosition(16, 16)
  const travel = async () => {
    game.advance(0.02)
    await game.settle()
    game.advance(0.5)
  }
  return { ...game, travel, onMapChange }
}

it('TESS-349: same-map travel preserves the run and entrance', async () => {
  const game = setup(1)
  await game.travel()
  expect(game.player.collisionX).toBe(32)
  expect(game.engine['entrance']).toEqual({ x: 0, y: 0 })
  expect(game.find('room').x).toBe(3)
  expect(game.onMapChange).not.toHaveBeenCalled()
  expect(game.request).not.toHaveBeenCalled()
})

it.each([1, 9])('TESS-349: paired portals to group %i reset only the scopes left', async group => {
  const game = setup(2, group)
  const back = { ...portal(1, 1), id: 2, mapId: 2, x: 2 }
  game.request.mockResolvedValueOnce({ ok: true, json: async () => groupMap(2, 1, 0, { mapGroupId: group }) })
    .mockResolvedValueOnce({ ok: true, json: async () => [back] })
  await game.travel()
  expect(game.mapId()).toBe(2)
  expect(game.engine['entrance']).toEqual({ x: 32, y: 16 })
  await game.travel()
  expect(game.mapId()).toBe(2)
  game.player.setCollisionPosition(16, 16)
  game.advance(0.02)
  game.player.setCollisionPosition(32, 16)
  await game.travel()
  expect(game.mapId()).toBe(1)
  expect(game.find('room').x).toBe(0)
  expect(game.find('block').x).toBe(group === 1 ? 3 : 0)
  expect(game.onMapChange).toHaveBeenCalledTimes(2)
})

it.each(['deleted', 'offline', 'outside', 'solid'])('TESS-349: restores control when destination is %s', async reason => {
  const game = setup(reason === 'deleted' ? 99 : 2, 9, reason === 'outside' ? 42 : 2)
  if (reason === 'offline') game.request.mockRejectedValueOnce(new Error('offline'))
  if (reason === 'solid') {
    const map = groupMap(2, 1, 0)
    map.layers.push({ ...map.layers[0], type: 'collision', visible: true, tiles: [{ x: 2, y: 1, tileIndex: 1, tilesetId: 1 }] })
    game.request.mockResolvedValueOnce({ ok: true, json: async () => map })
  }
  await game.travel()
  expect(game.mapId()).toBe(1)
  expect(game.find('room').x).toBe(3)
  game.press('d')
  game.advance(0.1)
  expect(game.player.collisionX).toBeGreaterThan(16)
})

it('TESS-349: failed event loading permits another attempt on re-entry', async () => {
  const game = setup(2, 9, 2, true)
  game.request.mockResolvedValueOnce({ ok: true, json: async () => groupMap(2, 1, 0) })
    .mockResolvedValueOnce({ ok: false, json: async () => undefined })
  await game.travel()
  expect(game.mapId()).toBe(1)
  expect(game.request).toHaveBeenCalledTimes(2)
  game.player.setCollisionPosition(32, 16)
  game.advance(0.02)
  game.player.setCollisionPosition(16, 16)
  await game.travel()
  expect(game.mapId()).toBe(2)
})

it('TESS-349: action-key warps only run once after a successful trip', async () => {
  const event = portal(1)
  event.properties = { ...event.properties, activation: 'on_interact', oneTime: true }
  const game = createEngine({ map: groupMap(1, 0, 0), events: [event], spawn: { x: 0, y: 1 } })
  for (const expected of [32, 0]) {
    game.player.setCollisionPosition(0, 16)
    game.player.direction = 'right'
    game.tap('k')
    game.advance(0.02)
    await game.settle()
    game.advance(0.5)
    expect(game.player.collisionX).toBe(expected)
  }
})
