import { expect, it } from 'vitest'
import { makeEvent, makeObject } from '../../__tests__/harness/fixtures'
import type { PlacedEnemy } from '../types'
import { firedTriggerIds, isSentByEnemy, isSentByObject, unusedTriggerId } from '../triggerIds'

const object = (properties: Record<string, unknown>) => {
  const base = makeObject('a', '100', 0, 0)
  return { ...base, properties: { ...base.properties, ...properties } }
}
const slime = (triggerId?: string | null): PlacedEnemy => ({ id: 'e', enemyTypeId: '7', x: 0, y: 0, facing: 'down', returns: 'on_room_exit', triggerId })
const event = (properties: Record<string, unknown>) => makeEvent(1, 0, 0, { properties })

it.each([
  ['an emitter', { emitter: { triggerId: 'x', condition: 'on_touched' } }, ['x']],
  ['an interaction', { interaction: { type: 'trigger', triggerId: 'x' } }, ['x']],
  ['the legacy field', { firesTriggerId: 'x' }, ['x']],
  ['empty IDs', { emitter: { triggerId: '', condition: 'on_touched' }, interaction: { type: 'trigger', triggerId: '' } }, []],
  ['a listener', { listener: { triggerId: 'x' }, respondsToTriggerId: 'x' }, []],
])('reads %s of an object', (_name, properties, ids) => {
  expect(firedTriggerIds([object(properties)], [], [])).toEqual(ids)
})

it.each([
  ['a trigger', { interaction: { type: 'trigger', triggerId: 'x' } }, ['x']],
  ['an item', { interaction: { type: 'item', triggerId: 'x' } }, ['x']],
  ['the legacy field', { interaction: { type: 'trigger', triggerId: '' }, firesTriggerId: 'x' }, ['x']],
  ['only the ID that is fired', { interaction: { type: 'trigger', triggerId: 'x' }, firesTriggerId: 'y' }, ['x']],
  ['no interaction', { firesTriggerId: 'x' }, []],
  ['an unknown interaction', { interaction: { type: 'warp', triggerId: 'x' } }, []],
])('reads %s of an event', (_name, properties, ids) => {
  expect(firedTriggerIds([], [event(properties)], [])).toEqual(ids)
})

it('returns every ID once, objects first', () => {
  const trigger = (triggerId: string) => ({ interaction: { type: 'trigger', triggerId } })
  expect(firedTriggerIds([object(trigger('b')), object(trigger('a'))], [event(trigger('a')), event(trigger('c'))], [slime('d'), slime('a'), slime('d'), slime(null), slime('')])).toEqual(['b', 'a', 'c', 'd'])
})

const emitter = (triggerId: string) => object({ emitter: { triggerId, condition: 'on_touched' } })

it.each([
  ['an empty map', [], [], 'trigger_1'],
  ['custom IDs', [emitter('lever'), emitter('plate')], [], 'trigger_3'],
  ['a deleted emitter', [emitter('trigger_2')], [], 'trigger_3'],
  ['several used numbers', [emitter('trigger_3'), emitter('trigger_4')], [], 'trigger_5'],
  ['an event', [], [event({ interaction: { type: 'trigger', triggerId: 'trigger_1' } })], 'trigger_2'],
  ['a listener of a deleted emitter', [object({ listener: { triggerId: 'trigger_1' } })], [], 'trigger_2'],
  ['the further triggers of a listener', [object({ listener: { triggerId: 'x', furtherTriggerIds: ['trigger_1'] } })], [], 'trigger_2'],
  ['the listener of an event', [], [event({ activation: 'on_trigger', listener: { triggerId: 'trigger_1' } })], 'trigger_2'],
  ['a legacy listener', [object({ respondsToTriggerId: 'trigger_1' })], [], 'trigger_2'],
])('TESS-156: finds an unused ID with %s', (_name, objects, events, id) => {
  expect(unusedTriggerId(objects, events, [])).toBe(id)
})

it('TESS-415: does not suggest an ID that an enemy uses', () => {
  expect(unusedTriggerId([], [], [slime('trigger_1'), slime('trigger_1'), slime()])).toBe('trigger_2')
})

it('TESS-415: finds who sends an ID', () => {
  expect(isSentByObject('x', [emitter('x')])).toBe(true)
  expect(isSentByObject('x', [emitter('x')], 'a')).toBe(false)
  expect(isSentByObject('x', [object({ listener: { triggerId: 'x' } })])).toBe(false)
  expect(isSentByEnemy('x', [slime(), slime('x')])).toBe(true)
  expect(isSentByEnemy('x', [slime('y')])).toBe(false)
})
