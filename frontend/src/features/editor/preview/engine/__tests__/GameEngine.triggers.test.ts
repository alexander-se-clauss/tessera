import { expect, it, vi } from 'vitest'
import { makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { MapObject, ObjectType } from '../../../model/types'
import { createEngine } from './harness/createEngine'

const base = makeObjectType('switch', 'switch', 0)
const switchType: ObjectType = {
  ...base,
  config: {
    ...base.config,
    isStateful: true,
    stateDefs: [
      { id: 'off', name: 'Off', sprite: { tileIndex: 0 }, collision: 'passable' },
      { id: 'on', name: 'On', sprite: { tileIndex: 1 }, collision: 'passable' },
    ],
  },
}

/** A switch that goes to a state when it hears one trigger and sends another one when its state changes. */
function relay(id: string, hears: string, targetStateId: string, sends?: string, initialStateId?: string): MapObject {
  const object = makeObject(id, 'switch', 0, 0)
  return {
    ...object,
    properties: {
      ...object.properties,
      initialStateId,
      listener: { triggerId: hears, targetStateId },
      emitter: sends ? { triggerId: sends, condition: 'on_state_change' } : undefined,
    },
  }
}

function setup(objects: MapObject[]) {
  const { engine, find } = createEngine({ map: makeMap(1, 'Test', { objects }), objectTypes: [switchType] })
  const fire = vi.spyOn(engine as unknown as { fireTrigger: (id: string) => void }, 'fireTrigger')
  return {
    fire: (id: string) => engine['fireTrigger'](id),
    fired: () => fire.mock.calls.map(([id]) => id),
    states: () => objects.map(({ id }) => find(id).properties.currentState),
  }
}

it('ends when an object hears its own trigger', () => {
  const { fire, fired, states } = setup([relay('a', 'go', 'on', 'go')])
  fire('go')
  expect(states()).toEqual(['on'])
  expect(fired()).toEqual(['go', 'go'])
})

it('ends when two objects trigger each other', () => {
  const { fire, fired, states } = setup([relay('a', 'ping', 'on', 'pong'), relay('b', 'pong', 'on', 'ping')])
  fire('ping')
  expect(states()).toEqual(['on', 'on'])
  expect(fired()).toEqual(['ping', 'pong', 'ping'])
})

it.each([
  ['its first state', undefined],
  ['its initial state', 'off'],
])('sends nothing when the object is already in %s', (_name, initialStateId) => {
  const { fire, fired } = setup([relay('a', 'go', 'off', 'done', initialStateId)])
  fire('go')
  expect(fired()).toEqual(['go'])
})

it('reaches all listeners, also over several steps', () => {
  const { fire, fired, states } = setup([
    relay('a', 'go', 'on', 'next'), relay('b', 'go', 'on'), relay('c', 'next', 'on', 'last'), relay('d', 'last', 'on'), relay('e', 'other', 'on'),
  ])
  fire('go')
  expect(states()).toEqual(['on', 'on', 'on', 'on', null])
  expect(fired()).toEqual(['go', 'next', 'last'])
})
