import { describe, expect, it } from 'vitest'
import { makeEvent, makeMap, makeObject, makeObjectType, withRules } from '../../../__tests__/harness/fixtures'
import type { MapObject, ObjectStateTransitionCondition, ObjectType } from '../../../model/types'
import { createEngine } from './harness/createEngine'

function switchType(id: string, condition: ObjectStateTransitionCondition): ObjectType {
  const type = makeObjectType(id, id, 0)
  return {
    ...type,
    config: {
      ...type.config,
      isStateful: true,
      stateDefs: [
        { id: 'off', name: 'Off', sprite: { tileIndex: 0 }, collision: 'passable' },
        { id: 'on', name: 'On', sprite: { tileIndex: 1 }, collision: 'passable' },
      ],
      stateTransitions: withRules([{ id: 't', fromStateId: 'off', toStateId: 'on', condition }]),
    },
  }
}

function object(id: string, type: string, x: number, properties: Partial<MapObject['properties']> & Record<string, unknown>): MapObject {
  const base = makeObject(id, type, x, 0)
  return { ...base, properties: { ...base.properties, ...properties } }
}

const loot = (id: string, x: number, properties: Record<string, unknown> = {}) =>
  object(id, 'item', x, { interaction: { type: 'collect', lootType: 'rupee', lootAmount: 1 }, ...properties })

/** The player stands in the upper left corner and looks right. */
function setup(objects: MapObject[], events: Parameters<typeof makeEvent>[3][] = []) {
  const game = createEngine({
    map: makeMap(1, 'Test', { objects }),
    objectTypes: [makeObjectType('item', 'item', 0), switchType('lever', 'on_interact'), switchType('plate', 'on_touched')],
    events: events.map((event, index) => makeEvent(index + 1, 1, 0, event)),
  })
  game.player.direction = 'right'
  return {
    ...game,
    act: () => { game.tap('k'); game.advance(0.02) },
    rupees: () => game.state.inventory.rupees,
    stateOf: (id: string) => game.find(id).properties.currentState,
  }
}

describe('hidden objects', () => {
  it('cannot be collected with the action key', () => {
    const { act, rupees, find } = setup([loot('a', 1, { visible: false })])
    act()
    expect(rupees()).toBe(0)
    expect(find('a')).toBeDefined()
  })

  it('cannot be activated with the action key or by contact', () => {
    const { act, stateOf } = setup([object('lever', 'lever', 1, { visible: false }), object('plate', 'plate', 0, { visible: false })])
    act()
    expect([stateOf('lever'), stateOf('plate')]).toEqual([null, null])
  })

  it('do not cover a visible object or an event in the same cell', () => {
    const covered = setup([object('lever', 'lever', 1, {}), loot('a', 1, { visible: false })])
    covered.act()
    expect(covered.stateOf('lever')).toBe('on')
    expect(covered.rupees()).toBe(0)

    const event = setup(
      [object('b', 'lever', 3, { listener: { triggerId: 'go', targetStateId: 'on' } }), loot('a', 1, { visible: false })],
      [{ type: 'trigger', properties: { interaction: { type: 'trigger', triggerId: 'go' } } }],
    )
    event.act()
    expect(event.stateOf('b')).toBe('on')
  })

  it('can be used after a trigger revealed them', () => {
    const { engine, act, rupees } = setup([loot('a', 1, { visible: false, listener: { triggerId: 'reveal' } })])
    act()
    expect(rupees()).toBe(0)
    engine['fireTrigger']('reveal')
    act()
    expect(rupees()).toBe(1)
  })
})

it('visible objects react to the action key and to contact', () => {
  const { act, stateOf } = setup([object('lever', 'lever', 1, {}), object('plate', 'plate', 0, {})])
  act()
  expect([stateOf('lever'), stateOf('plate')]).toEqual(['on', 'on'])
})
