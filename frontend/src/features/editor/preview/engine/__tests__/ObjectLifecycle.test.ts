import { expect, it } from 'vitest'
import { makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { MapObject, ObjectInstanceProperties, ObjectType } from '../../../model/types'
import { ObjectLifecycle } from '../ObjectLifecycle'

const plain = makeObjectType('plain', 'plain', 0)
const door: ObjectType = {
  ...makeObjectType('door', 'door', 0),
  config: { ...plain.config, isStateful: true, stateDefs: ['closed', 'open'].map((id) => ({ id, name: id, sprite: { tileIndex: 0 }, collision: 'solid' })) },
}
const TYPES = new Map([['plain', plain], ['door', door]])

function object(id: string, type: string, properties: Partial<ObjectInstanceProperties>): MapObject {
  const base = makeObject(id, type, 0, 0)
  return { ...base, properties: { ...base.properties, ...properties } }
}

/** A map in the game whose objects have just begun. */
function start(placed: MapObject[]) {
  const lifecycle = new ObjectLifecycle(TYPES)
  const map = makeMap(1, 'A')
  map.objects = lifecycle.begin(map.id, placed)
  return { lifecycle, map, begun: structuredClone(map.objects), ids: () => map.objects.map(({ id }) => id) }
}

it('restores position, properties and removed objects, in the initial order', () => {
  const { lifecycle, map, begun, ids } = start([
    object('taken', 'plain', { resetBehavior: 'on_room_exit', interaction: { type: 'collect' } }),
    object('gone', 'plain', { interaction: { type: 'collect' } }),
    object('crate', 'plain', { resetBehavior: 'on_room_exit', movement: { pattern: 'push_once' } }),
    object('other', 'plain', { resetBehavior: 'on_group_exit', movement: { pattern: 'push_once' } }),
  ])
  lifecycle.remove(map, 'taken')
  lifecycle.remove(map, 'gone')
  const [crate, other] = map.objects
  Object.assign(crate, { x: 3, properties: { ...crate.properties, movement: null, solidOverride: false } })
  Object.assign(other, { x: 4, properties: { ...other.properties, movement: null } })
  const moved = structuredClone(other)

  const reset = lifecycle.reset(map, 'on_room_exit')
  expect(map.objects).toEqual([begun[0], begun[2], moved])
  expect(map.objects[1]).toBe(crate)
  expect(reset.map(({ id }) => id)).toEqual(['taken', 'crate'])

  // What the game does with a restored object does not change the next reset.
  map.objects[0].x = 9
  lifecycle.reset(map, 'on_room_exit')
  expect(map.objects[0]).toEqual(begun[0])
  expect(ids()).toEqual(['taken', 'crate', 'other'])
})

it.each([
  [{ initialStateId: 'open', currentState: 'closed' }, 'open'], [{ initialStateId: 'open', currentState: null }, 'open'], [{ currentState: null }, 'closed'],
])('brings an object with the states %j to "%s"', (states, expected) => {
  const { lifecycle, map } = start([object('a', 'door', { ...states, resetBehavior: 'on_respawn' })])
  map.objects[0].properties.currentState = 'other'
  lifecycle.reset(map, 'on_respawn')
  expect(map.objects[0].properties.currentState).toBe(expected)
})

it('hides an object that spawns, at the start and after a reset', () => {
  const { lifecycle, map } = start([object('a', 'plain', { listener: { triggerId: 'go', spawns: true }, resetBehavior: 'on_respawn' })])
  expect(map.objects[0].properties.visible).toBe(false)
  map.objects[0].properties.visible = true
  lifecycle.reset(map, 'on_respawn')
  expect(map.objects[0].properties.visible).toBe(false)
})

it('resets to the current phase of the story', () => {
  const crate = object('crate', 'plain', { resetBehavior: 'on_respawn' })
  const { lifecycle, map } = start([crate])
  const after = [{ ...crate, x: 2 }, object('new', 'plain', {})]
  const { changed, removed } = lifecycle.changePhase(map, [crate], after)
  expect([changed.map(({ object }) => object.id), removed]).toEqual([['crate'], []])
  map.objects[0].x = 4
  lifecycle.reset(map, 'on_respawn')
  expect(map.objects.map(({ id, x }) => [id, x])).toEqual([['crate', 2], ['new', 0]])
})

it('resets the room before its group, and the group only when the player leaves it', () => {
  const [a, b, c, alone] = [[1, 7], [2, 7], [3, 8], [4, null]].map(([id, mapGroupId]) => makeMap(id!, 'Map', { mapGroupId }))
  const loaded = [a, b, c, alone]
  const resets = (from: typeof a, to: typeof a) => new ObjectLifecycle().resetsOnExit(from, to, loaded).map(({ maps, moment }) => [moment, ...maps.map(({ id }) => id)])
  expect(resets(a, b)).toEqual([['on_room_exit', 1]])
  expect(resets(a, c)).toEqual([['on_room_exit', 1], ['on_group_exit', 1, 2]])
  // A map without a group is one of its own.
  expect(resets(alone, a)).toEqual([['on_room_exit', 4], ['on_group_exit', 4]])
})
