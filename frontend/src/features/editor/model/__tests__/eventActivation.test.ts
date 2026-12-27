import { expect, it } from 'vitest'
import { eventActivation, eventResetBehavior, isOneTimeEvent } from '../eventActivation'

const read = (properties: Record<string, unknown>) => [eventActivation(properties), isOneTimeEvent(properties), eventResetBehavior(properties)]

it.each<[string, Record<string, unknown>, unknown[]]>([
  ['an older event', { interaction: { type: 'trigger', triggerId: 'go' } }, ['on_interact', false, 'never']],
  ['unknown values', { activation: 'on_tuesday', oneTime: 'yes', resetBehavior: 'later' }, ['on_interact', false, 'never']],
  ['saved choices', { activation: 'on_enter', oneTime: true, resetBehavior: 'on_group_exit' }, ['on_enter', true, 'on_group_exit']],
])('TESS-425: reads %s', (_name, properties, expected) => {
  expect(read(properties)).toEqual(expected)
})
