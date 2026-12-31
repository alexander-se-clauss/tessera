// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { MapObject, ObjectType, TransitionRule } from '../../../model/types'
import { createEngine } from './harness/createEngine'

const GROUP = 7
const KEY = { item: 'small_key', consume: true }
const USE_KEY: TransitionRule = { condition: 'on_interact', requirement: KEY }
const TRIGGER: TransitionRule = { condition: 'on_trigger' }

const type = makeObjectType('door', 'door', 0)
const DOOR: ObjectType = {
  ...type,
  config: {
    ...type.config,
    isStateful: true,
    stateDefs: ['closed', 'half', 'open'].map((id) => ({ id, name: id, sprite: { tileIndex: 0 }, collision: 'solid' })),
    stateTransitions: [{ id: 'first', fromStateId: 'closed', toStateId: 'half' }, { id: 'second', fromStateId: 'half', toStateId: 'open' }],
  },
}

/** The player looks at the door in the cell 1,0. A second door with the same tile is at 3,0. */
function setup(rules: Partial<MapObject['properties']>, { keys = 0, second = {} }: { keys?: number; second?: Partial<MapObject['properties']> } = {}) {
  const door = (id: string, x: number, properties: Partial<MapObject['properties']>): MapObject => {
    const object = makeObject(id, 'door', x, 0)
    return { ...object, properties: { ...object.properties, initialStateId: 'closed', listener: { triggerId: 'go' }, ...properties } }
  }
  const game = createEngine({ map: makeMap(1, 'Test', { mapGroupId: GROUP, objects: [door('near', 1, rules), door('far', 3, second)] }), objectTypes: [DOOR] })
  game.player.direction = 'right'
  for (let count = 0; count < keys; count += 1) game.state.addSmallKey(GROUP)
  const stateOf = (id: string) => game.find(id).properties.currentState
  return {
    use: () => { game.tap('k'); game.advance(1); return stateOf('near') },
    trigger: () => { game.engine['fireTrigger']('go'); game.advance(1); return stateOf('near') },
    far: () => stateOf('far'),
    keys: () => game.state.inventory.smallKeys[GROUP] ?? 0,
  }
}

describe('TESS-442: the rule of an object', () => {
  it('starts all transitions and uses up one item per run', () => {
    const door = setup({ transitionRule: USE_KEY }, { keys: 2 })
    expect([door.trigger(), door.keys()]).toEqual(['closed', 2])
    expect([door.use(), door.keys()]).toEqual(['open', 1])
  })

  it('does not start without the item', () => {
    expect(setup({ transitionRule: USE_KEY }).use()).toBe('closed')
  })

  it('belongs to one object, not to its tile', () => {
    const doors = setup({ transitionRule: USE_KEY }, { keys: 1, second: { transitionRule: TRIGGER } })
    expect([doors.trigger(), doors.far(), doors.keys()]).toEqual(['closed', 'open', 1])
    expect([doors.use(), doors.keys()]).toEqual(['open', 0])
  })
})

it('TESS-442: an item that is stored for a trigger is still needed and used up', () => {
  const rule = { transitionRule: { condition: 'on_trigger' as const, requirement: KEY } }
  expect(setup(rule).trigger()).toBe('closed')
  const door = setup(rule, { keys: 2 })
  expect([door.trigger(), door.keys()]).toEqual(['open', 1])
})
