// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { makeMap, makeObject, makeObjectType, withRules } from '../../../__tests__/harness/fixtures'
import type { MapObject, ObjectStateDef, ObjectType, TriggerCondition } from '../../../model/types'
import { createEngine } from './harness/createEngine'

function switchType(id: string, collision: ObjectStateDef['collision']): ObjectType {
  const type = makeObjectType(id, id, 0)
  const both = ['on_touched', 'on_interact'] as const
  return {
    ...type,
    config: {
      ...type.config,
      isStateful: true,
      stateDefs: ['off', 'on'].map((name) => ({ id: name, name, sprite: { tileIndex: 0 }, collision })),
      stateTransitions: withRules(both.flatMap((condition) => [
        { id: `${condition}-1`, fromStateId: 'off', toStateId: 'on', condition },
        { id: `${condition}-2`, fromStateId: 'on', toStateId: 'off', condition },
      ])),
    },
  }
}

const crate = makeObjectType('crate', 'crate', 0)
const TYPES = [
  makeObjectType('plate', 'plate', 0),
  { ...crate, config: { ...crate.config, defaultSolid: true } },
  switchType('solidSwitch', 'solid'),
  switchType('floorSwitch', 'passable'),
]

function emitter(type: string, condition: TriggerCondition, x = 1, y = 0, properties: Partial<MapObject['properties']> = {}): MapObject {
  const object = makeObject('sender', type, x, y)
  return { ...object, properties: { ...object.properties, emitter: { triggerId: 'go', condition }, ...properties } }
}

/** The player starts in the upper left corner. */
function setup(object: MapObject) {
  const game = createEngine({ map: makeMap(1, 'Test', { objects: [object] }), objectTypes: TYPES })
  const fire = vi.spyOn(game.engine as unknown as { fireTrigger: (id?: string | null) => void }, 'fireTrigger')
  return {
    ...game,
    hold: (key: string, seconds: number) => { game.press(key); game.advance(seconds); game.release(key) },
    act: () => { game.tap('k'); game.advance(0.02) },
    sent: () => fire.mock.calls.flatMap(([id]) => id ?? []),
    state: () => game.find('sender').properties.currentState,
  }
}

describe('TESS-218: touch', () => {
  it.each(['plate', 'floorSwitch'])('is sent once while the player stands on a %s, and again after coming back', (type) => {
    const { advance, hold, player, sent } = setup(emitter(type, 'on_touched'))
    hold('d', 0.26)
    advance(1)
    expect(player.tileX).toBe(1)
    expect(sent()).toEqual(['go'])
    hold('a', 0.1)
    expect(player.tileX).toBe(0)
    hold('d', 0.2)
    expect(sent()).toEqual(['go', 'go'])
  })

  it('changes the state of a switch once per contact', () => {
    const { advance, hold, state } = setup(emitter('floorSwitch', 'on_touched'))
    hold('d', 0.26)
    advance(1)
    expect(state()).toBe('on')
    hold('a', 0.1)
    hold('d', 0.2)
    expect(state()).toBe('off')
  })

  it.each(['crate', 'solidSwitch'])('is sent once when the player walks against a solid %s, until the player leaves', (type) => {
    const { advance, hold, player, sent } = setup(emitter(type, 'on_touched', 2))
    hold('d', 2)
    expect(player.tileX).toBe(1)
    advance(0.5)
    hold('d', 0.5)
    expect(sent()).toEqual(['go'])
    hold('a', 0.2)
    hold('d', 0.5)
    expect(sent()).toEqual(['go', 'go'])
  })

  it('reaches a solid switch', () => {
    const { hold, state } = setup(emitter('solidSwitch', 'on_touched'))
    hold('d', 1)
    expect(state()).toBe('on')
  })

  it('is not sent when the player walks along a solid object', () => {
    const { hold, player, sent } = setup(emitter('crate', 'on_touched', 1, 1))
    hold('d', 0.75)
    expect(player.tileX).toBeGreaterThan(1)
    expect(sent()).toEqual([])
  })

  it('is sent by an object that is collected', () => {
    const { hold, sent } = setup(emitter('plate', 'on_touched', 1, 0, { interaction: { type: 'collect', lootType: 'rupee' } }))
    hold('d', 1)
    expect(sent()).toEqual(['go'])
  })
})

describe('TESS-218: interaction', () => {
  it.each(['plate', 'crate'])('is sent once per action by a %s without an interaction', (type) => {
    const { act, advance, player, sent } = setup(emitter(type, 'on_interact'))
    player.direction = 'right'
    act()
    advance(1)
    expect(sent()).toEqual(['go'])
    act()
    expect(sent()).toEqual(['go', 'go'])
  })

  it('is sent together with a transition or an interaction', () => {
    const lever = setup(emitter('solidSwitch', 'on_interact'))
    lever.player.direction = 'right'
    lever.act()
    expect([lever.state(), lever.sent()]).toEqual(['on', ['go']])

    const bell = setup(emitter('crate', 'on_interact', 1, 0, { interaction: { type: 'trigger', triggerId: 'bell' } }))
    bell.player.direction = 'right'
    bell.act()
    expect(bell.sent()).toEqual(['bell', 'go'])
  })
})

it.each<[TriggerCondition, string[]]>([['on_pushed', ['go']], ['on_touched', ['go']], ['on_interact', []]])('a pushed object with the condition %s sends %j', (condition, expected) => {
  const { find, hold, sent } = setup(emitter('crate', condition, 1, 0, { movement: { pattern: 'push_once' } }))
  hold('d', 0.02)
  hold('s', 0.3)
  expect(find('sender').x).toBe(2)
  expect(sent()).toEqual(expected)
})
