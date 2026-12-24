// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import { makeMap, makeObject, makeObjectType, withRules } from '../../../__tests__/harness/fixtures'
import type { ItemRequirement, ObjectStateTransitionCondition, ObjectType } from '../../../model/types'
import { createEngine } from './harness/createEngine'

const GROUP = 7
const KEY: ItemRequirement = { item: 'small_key', consume: true }

/** A door in the cell 1,0 with the states closed, half and open. The player stands left of it and looks at it. */
function setup({ keys = 0, group = GROUP, requirement = KEY, second, condition = 'on_touched' }: {
  keys?: number; group?: number; requirement?: ItemRequirement; second?: ItemRequirement; condition?: ObjectStateTransitionCondition
} = {}) {
  const base = makeObjectType('door', 'door', 0)
  const type: ObjectType = {
    ...base,
    config: {
      ...base.config,
      isStateful: true,
      stateDefs: ['closed', 'half', 'open'].map((id) => ({ id, name: id, sprite: { tileIndex: 0 }, collision: id === 'open' ? 'passable' : 'solid' })),
      stateTransitions: withRules([
        { id: '1', fromStateId: 'closed', toStateId: 'half', condition, requirement },
        { id: '2', fromStateId: 'half', toStateId: 'open', condition, requirement: second },
      ]),
    },
  }
  const object = makeObject('door', 'door', 1, 0)
  const sends = condition === 'on_interact' ? condition : 'on_touched'
  const properties = { ...object.properties, emitter: { triggerId: 'used', condition: sends }, listener: { triggerId: 'go' } } as const
  const game = createEngine({ map: makeMap(1, 'Test', { mapGroupId: GROUP, objects: [{ ...object, properties }] }), objectTypes: [type] })
  game.player.direction = 'right'
  for (let index = 0; index < keys; index += 1) game.state.addSmallKey(group)
  const spy = vi.spyOn(game.engine as unknown as { fireTrigger: (id?: string | null) => void }, 'fireTrigger')
  return {
    ...game,
    hold: (key: string, seconds: number) => { game.press(key); game.advance(seconds); game.release(key) },
    fired: () => spy.mock.calls.flatMap(([id]) => id ?? []),
    door: () => game.find('door').properties.currentState,
    keys: () => game.state.inventory.smallKeys[group] ?? 0,
  }
}

it.each<[string, ItemRequirement | undefined]>([['the first', undefined], ['every', KEY]])('TESS-275: a touched door uses one key if %s step needs it', (_name, second) => {
  const { door, fired, hold, keys, player } = setup({ keys: 3, second })
  hold('d', 1)
  expect([door(), keys()]).toEqual(['open', 2])
  expect(player.tileX).toBeGreaterThan(1)
  expect(fired()).toEqual(['used'])
})

it.each([['without a key', 0, GROUP], ['with a key of another dungeon', 1, 8]])('TESS-275: nothing happens %s', (_name, count, group) => {
  const { door, fired, hold, keys, player } = setup({ keys: count, group })
  hold('d', 1)
  expect([door(), keys(), player.tileX]).toEqual([null, count, 0])
  expect(fired()).toEqual([])
})

it('TESS-275: the key stays if it is not used up', () => {
  const { door, hold, keys } = setup({ keys: 1, requirement: { ...KEY, consume: false } })
  hold('d', 1)
  expect([door(), keys()]).toEqual(['open', 1])
})

it('TESS-275: a run stops before a step whose item is missing', () => {
  const { door, hold, keys } = setup({ keys: 1, second: { item: 'boss_key', consume: true } })
  hold('d', 1)
  expect([door(), keys()]).toEqual(['half', 0])
})

it.each([[0, null, []], [1, 'open', ['used']]])('TESS-275: the action key with %i keys', (count, state, triggers) => {
  const { advance, door, fired, tap } = setup({ keys: count, condition: 'on_interact' })
  tap('k')
  advance(1)
  expect(door()).toBe(state)
  expect(fired()).toEqual(triggers)
})

it.each([[0, null], [1, 'open']])('TESS-275: a trigger with %i keys', (count, state) => {
  const { advance, door, engine } = setup({ keys: count, condition: 'on_trigger' })
  engine['fireTrigger']('go')
  advance(1)
  expect(door()).toBe(state)
})
