import { expect, it } from 'vitest'
import { makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { MapObject, ObjectInstanceProperties, ObjectType } from '../../../model/types'
import { resetObjects } from '../objectReset'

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

it('restores position, properties and collected objects, in the initial order', () => {
  const initial = [
    object('taken', 'plain', { resetBehavior: 'on_room_exit', interaction: { type: 'collect' } }),
    object('gone', 'plain', { interaction: { type: 'collect' } }),
    object('crate', 'plain', { resetBehavior: 'on_room_exit', movement: { pattern: 'push_once' } }),
    object('other', 'plain', { resetBehavior: 'on_group_exit', movement: { pattern: 'push_once' } }),
  ]
  const crate = { ...object('crate', 'plain', { resetBehavior: 'on_room_exit', movement: null, solidOverride: false }), x: 3 }
  const other = { ...object('other', 'plain', { resetBehavior: 'on_group_exit', movement: null }), x: 4 }
  const map = makeMap(1, 'A', { objects: [crate, other] })
  const reset = resetObjects(map, initial, TYPES, 'on_room_exit')
  expect(map.objects).toEqual([initial[0], initial[2], { ...initial[3], x: 4, properties: { ...initial[3].properties, movement: null } }])
  expect(map.objects[1]).toBe(crate)
  expect(reset.map(({ id }) => id)).toEqual(['taken', 'crate'])
  expect(map.objects[0]).not.toBe(initial[0])
})

it.each([
  [{ initialStateId: 'open', currentState: 'closed' }, 'open'], [{ initialStateId: 'open', currentState: null }, 'open'], [{ currentState: null }, 'closed'],
])('brings an object with the states %j to "%s"', (states, expected) => {
  const map = makeMap(1, 'A', { objects: [object('a', 'door', { currentState: 'other' })] })
  resetObjects(map, [object('a', 'door', { ...states, resetBehavior: 'on_respawn' })], TYPES, 'on_respawn')
  expect(map.objects[0].properties.currentState).toBe(expected)
})
