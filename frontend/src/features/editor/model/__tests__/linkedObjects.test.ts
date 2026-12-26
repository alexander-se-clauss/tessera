import { expect, test } from 'vitest'
import { makeObject } from '../../__tests__/harness/fixtures'
import { findLinkedObjectIds } from '../linkedObjects'

test('links match opposite trigger roles and exclude the selected object', () => {
  const selected = makeObject('selected', 'switch', 0, 0)
  const listener = makeObject('listener', 'door', 1, 0)
  const emitter = makeObject('emitter', 'switch', 2, 0)
  const other = makeObject('other', 'door', 3, 0)
  selected.properties.emitter = { triggerId: 'gate', condition: 'on_interact' }
  selected.properties.listener = { triggerId: 'reset' }
  listener.properties.listener = { triggerId: 'gate' }
  emitter.properties.emitter = { triggerId: 'reset', condition: 'on_touched' }
  other.properties.listener = { triggerId: 'reset' }
  const objects = [selected, listener, emitter, other]
  expect(findLinkedObjectIds(objects, selected.id)).toEqual(new Set(['listener', 'emitter']))
  expect(findLinkedObjectIds(objects, null)).toEqual(new Set())
  selected.properties.listener.triggerId = 'gate'
  expect(findLinkedObjectIds(objects, selected.id)).toEqual(new Set(['listener']))
})

test('TESS-419: a listener is linked with the emitters of all its triggers', () => {
  const chest = makeObject('chest', 'chest', 0, 0)
  chest.properties.listener = { triggerId: 'a', furtherTriggerIds: ['b'] }
  const [a, b, c] = ['a', 'b', 'c'].map((id, x) => {
    const lever = makeObject(id, 'switch', x, 1)
    lever.properties.emitter = { triggerId: id, condition: 'on_interact' }
    return lever
  })
  const objects = [chest, a, b, c]
  expect(findLinkedObjectIds(objects, 'chest')).toEqual(new Set(['a', 'b']))
  expect(findLinkedObjectIds(objects, 'b')).toEqual(new Set(['chest']))
  expect(findLinkedObjectIds(objects, 'c')).toEqual(new Set())
})
