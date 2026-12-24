// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { makeMap, makeObject, makeObjectType, withRules } from '../../../__tests__/harness/fixtures'
import type { MapObject, ObjectStateDef, ObjectStateTransitionCondition, ObjectType } from '../../../model/types'
import { createEngine, groupMap } from './harness/createEngine'

type Step = [from: string, to: string, condition?: ObjectStateTransitionCondition]

function stateful(id: string, states: Array<Partial<ObjectStateDef> & { id: string }>, steps: Step[]): ObjectType {
  const type = makeObjectType(id, id, 0)
  return {
    ...type,
    config: {
      ...type.config,
      isStateful: true,
      stateDefs: states.map((state) => ({ name: state.id, sprite: { tileIndex: 0 }, collision: 'passable', ...state })),
      stateTransitions: withRules(steps.map(([fromStateId, toStateId, condition = 'on_trigger'], index) => ({ id: String(index), fromStateId, toStateId, condition }))),
    },
  }
}

const TYPES = [
  stateful('door', [{ id: 'closed', collision: 'solid' }, { id: 'half', collision: 'solid' }, { id: 'open', absent: true }], [['closed', 'half'], ['half', 'open']]),
  stateful('lamp', [{ id: 'off' }, { id: 'on' }], [['off', 'on'], ['on', 'off'], ['off', 'on', 'on_touched'], ['on', 'off', 'on_touched']]),
  stateful('maze', [{ id: 'a' }, { id: 'b' }, { id: 'c' }], [['a', 'b'], ['b', 'a'], ['b', 'c']]),
]

function object(id: string, type: string, x: number, properties: Partial<MapObject['properties']> = {}): MapObject {
  const base = makeObject(id, type, x, 0)
  return { ...base, properties: { ...base.properties, listener: { triggerId: 'go' }, ...properties } }
}

function setup(objects: MapObject[], options: Parameters<typeof createEngine>[0] = {}) {
  const game = createEngine({ map: makeMap(1, 'Test', { objects }), objectTypes: TYPES, ...options })
  const spy = vi.spyOn(game.engine as unknown as { fireTrigger: (id?: string | null) => void }, 'fireTrigger')
  return {
    ...game,
    fire: (id = 'go') => game.engine['fireTrigger'](id),
    fired: () => spy.mock.calls.flatMap(([id]) => id ?? []),
    state: (id = objects[0].id) => game.find(id).properties.currentState,
  }
}

const emits = { emitter: { triggerId: 'done', condition: 'on_state_change' as const } }

describe('TESS-220: a trigger', () => {
  it('runs through all states, 150 ms each, and reports the change once', () => {
    const { advance, engine, fire, fired, state } = setup([object('d', 'door', 2, emits)])
    fire()
    expect(state()).toBe('half')
    advance(0.14)
    expect(state()).toBe('half')
    expect(engine['objectCollision'].isSolid(2, 0)).toBe(true)
    expect(fired()).toEqual(['go'])
    advance(0.02)
    expect(state()).toBe('open')
    expect(engine['objectCollision'].isSolid(2, 0)).toBe(false)
    advance(1)
    expect(fired()).toEqual(['go', 'done'])
  })

  it('changes nothing with another ID or without a transition from the current state', () => {
    const { advance, fire, state } = setup([object('d', 'door', 2), object('e', 'door', 3, { currentState: 'open' })])
    fire('other')
    advance(1)
    expect(state()).toBeNull()
    fire()
    advance(1)
    expect(state('e')).toBe('open')
  })

  it('goes directly to the target state of the listener', () => {
    const { advance, fire, state } = setup([object('d', 'door', 2, { listener: { triggerId: 'go', targetStateId: 'open' } })])
    fire()
    expect(state()).toBe('open')
    advance(1)
    expect(state()).toBe('open')
  })

  it('changes a lamp once', () => {
    const { advance, fire, state } = setup([object('l', 'lamp', 2)])
    fire()
    advance(1)
    expect(state()).toBe('on')
    fire()
    advance(1)
    expect(state()).toBe('off')
  })

  it('prefers a transition to a new state', () => {
    const { advance, fire, state } = setup([object('m', 'maze', 2)])
    fire()
    advance(1)
    expect(state()).toBe('c')
  })

  it('is ignored during a run', () => {
    const { advance, fire, fired, state } = setup([
      object('d', 'door', 2, emits), object('e', 'door', 3, { listener: { triggerId: 'go', targetStateId: 'closed' } }),
    ])
    fire()
    advance(0.1)
    fire()
    expect(state()).toBe('half')
    advance(0.06)
    expect(state()).toBe('open')
    expect(fired().filter((id) => id === 'done')).toHaveLength(1)
  })
})

it('TESS-220: a touched switch opens a door that can be walked through', () => {
  const { find, hold, player, state } = (() => {
    const game = setup([
      object('switch', 'lamp', 1, { listener: undefined, emitter: { triggerId: 'go', condition: 'on_touched' } }), object('d', 'door', 3),
    ])
    return { ...game, hold: (seconds: number) => { game.press('d'); game.advance(seconds) } }
  })()
  hold(0.3)
  expect(find('switch').properties.currentState).toBe('on')
  hold(1)
  expect(state('d')).toBe('open')
  expect(player.tileX).toBeGreaterThan(3)
})

it.each([['lamps', 'lamp', 'on'], ['doors', 'door', 'open']])('TESS-220: two %s that trigger each other change once', (_name, type, last) => {
  const link = (hears: string, sends: string) => ({ listener: { triggerId: hears }, emitter: { triggerId: sends, condition: 'on_state_change' as const } })
  const { advance, fire, fired, state } = setup([object('a', type, 2, link('go', 'back')), object('b', type, 3, link('back', 'go'))])
  fire()
  advance(2)
  expect([state('a'), state('b')]).toEqual([last, last])
  expect(fired()).toEqual(['go', 'back', 'go'])
})

it('TESS-220: unfinished runs go to their last state when the map changes', async () => {
  const chained = object('c', 'door', 1, { listener: { triggerId: 'done' } })
  const maps = [groupMap(1, 0, 0, { objects: [object('d', 'door', 2, emits), chained] }), groupMap(2, 1, 0)]
  const game = setup([], { map: maps[0], maps, spawn: { x: 4, y: 3 } })
  const { objects } = game.engine['map']
  const states = () => objects.map(({ properties }) => properties.currentState)
  game.press('d')
  game.advance(0.02)
  await game.settle()
  game.fire()
  expect(states()).toEqual(['half', null])
  game.advance(0.02)
  expect(states()).toEqual(['half', null])
  while (game.mapId() === 1) game.advance(0.02)
  expect(states()).toEqual(['open', 'open'])
})
