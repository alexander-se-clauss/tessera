import { expect, it } from 'vitest'
import { makeEvent, makeObject } from '../../__tests__/harness/fixtures'
import { firedTriggerIds } from '../triggerIds'

const object = (properties: Record<string, unknown>) => {
  const base = makeObject('a', '100', 0, 0)
  return { ...base, properties: { ...base.properties, ...properties } }
}
const event = (properties: Record<string, unknown>) => makeEvent(1, 0, 0, { properties })

it.each([
  ['an emitter', { emitter: { triggerId: 'x', condition: 'on_touched' } }, ['x']],
  ['an interaction', { interaction: { type: 'trigger', triggerId: 'x' } }, ['x']],
  ['the legacy field', { firesTriggerId: 'x' }, ['x']],
  ['empty IDs', { emitter: { triggerId: '', condition: 'on_touched' }, interaction: { type: 'trigger', triggerId: '' } }, []],
  ['a listener', { listener: { triggerId: 'x' }, respondsToTriggerId: 'x' }, []],
])('reads %s of an object', (_name, properties, ids) => {
  expect(firedTriggerIds([object(properties)], [])).toEqual(ids)
})

it.each([
  ['a trigger', { interaction: { type: 'trigger', triggerId: 'x' } }, ['x']],
  ['an item', { interaction: { type: 'item', triggerId: 'x' } }, ['x']],
  ['the legacy field', { interaction: { type: 'trigger', triggerId: '' }, firesTriggerId: 'x' }, ['x']],
  ['only the ID that is fired', { interaction: { type: 'trigger', triggerId: 'x' }, firesTriggerId: 'y' }, ['x']],
  ['no interaction', { firesTriggerId: 'x' }, []],
  ['an unknown interaction', { interaction: { type: 'warp', triggerId: 'x' } }, []],
])('reads %s of an event', (_name, properties, ids) => {
  expect(firedTriggerIds([], [event(properties)])).toEqual(ids)
})

it('returns every ID once, objects first', () => {
  const trigger = (triggerId: string) => ({ interaction: { type: 'trigger', triggerId } })
  expect(firedTriggerIds([object(trigger('b')), object(trigger('a'))], [event(trigger('a')), event(trigger('c'))])).toEqual(['b', 'a', 'c'])
})
