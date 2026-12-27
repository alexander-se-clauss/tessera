import { expect, it } from 'vitest'
import { eventActivation, eventResetBehavior, eventTriggerIds, isOneTimeEvent } from '../eventActivation'

const read = (properties: Record<string, unknown>) => [eventActivation(properties), isOneTimeEvent(properties), eventResetBehavior(properties)]

it.each<[string, Record<string, unknown>, unknown[]]>([
  ['an older event', { interaction: { type: 'trigger', triggerId: 'go' } }, ['on_interact', false, 'never']],
  ['unknown values', { activation: 'on_tuesday', oneTime: 'yes', resetBehavior: 'later' }, ['on_interact', false, 'never']],
  ['saved choices', { activation: 'on_enter', oneTime: true, resetBehavior: 'on_group_exit' }, ['on_enter', true, 'on_group_exit']],
])('TESS-425: reads %s', (_name, properties, expected) => {
  expect(read(properties)).toEqual(expected)
})

it.each<[string, Record<string, unknown>, string[]]>([
  ['a listener', { activation: 'on_trigger', listener: { triggerId: 'a', furtherTriggerIds: ['b', 'a'] } }, ['a', 'b']],
  ['a listener without an ID', { activation: 'on_trigger', listener: { triggerId: '' } }, []],
  ['no listener', { activation: 'on_trigger' }, []],
  ['another activation', { activation: 'on_enter', listener: { triggerId: 'a' } }, []],
])('TESS-427: reads the triggers of %s', (_name, properties, expected) => {
  expect(eventTriggerIds(properties)).toEqual(expected)
})
