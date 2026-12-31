// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import { makeMap, makeObject, makeObjectType, PROPS_ID, withRules } from '../../../__tests__/harness/fixtures'
import type { MapObject, ObjectType } from '../../../model/types'
import { createEngine } from './harness/createEngine'

const plain = makeObjectType('crate', 'crate', 1)
const crate: ObjectType = { ...plain, config: { ...plain.config, defaultSolid: true } }
const gate = makeObjectType('gate', 'gate', 0)
const door: ObjectType = {
  ...gate,
  config: {
    ...gate.config,
    isStateful: true,
    stateDefs: [
      { id: 'closed', name: 'Closed', sprite: { tileIndex: 0 }, collision: 'solid' },
      { id: 'open', name: 'Open', sprite: { tileIndex: 0 }, collision: 'solid', absent: true },
    ],
    stateTransitions: withRules([
      { id: 'open', fromStateId: 'closed', toStateId: 'open', condition: 'on_interact' },
      { id: 'close', fromStateId: 'open', toStateId: 'closed', condition: 'on_interact' },
    ]),
  },
}

/** The player stands left of the door and looks at it. */
function setup(properties: Partial<MapObject['properties']> = {}, others: MapObject[] = []) {
  const object = makeObject('door', 'gate', 1, 0)
  const game = createEngine({
    map: makeMap(1, 'Test', { objects: [...others, { ...object, properties: { ...object.properties, ...properties } }] }),
    objectTypes: [door, crate],
    images: { [`${PROPS_ID}:0`]: 'door', [`${PROPS_ID}:1`]: 'crate' },
  })
  game.player.direction = 'right'
  return {
    ...game,
    act: () => { game.tap('k'); game.advance(0.02) },
    walkRight: () => { game.press('d'); game.advance(2); game.release('d') },
    sprites: () => game.drawn().map(({ name }) => name).filter((name) => name !== 'player'),
    state: () => game.find('door').properties.currentState,
  }
}

it('TESS-274: a door can be walked through after its transition', () => {
  const { act, player, sprites, state, walkRight } = setup()
  walkRight()
  expect(player.tileX).toBe(0)
  act()
  expect(state()).toBe('open')
  expect(sprites()).toEqual([])
  walkRight()
  expect(player.tileX).toBeGreaterThan(1)
})

it.each(['on_interact', 'on_touched'] as const)('an absent object cannot be used or touched, but a trigger brings it back: %s', (condition) => {
  const { act, engine, player, sprites, state, walkRight } = setup({ initialStateId: 'open', transitionRule: { condition }, listener: { triggerId: 'close', targetStateId: 'closed' } })
  act()
  expect(state()).toBe('open')
  walkRight()
  expect(player.tileX).toBeGreaterThan(1)
  expect(state()).toBe('open')
  engine['fireTrigger']('close')
  expect(state()).toBe('closed')
  expect(sprites()).toEqual(['door'])
})

it('an absent object does not affect a solid or pushed object in its cell', () => {
  const box = makeObject('box', 'crate', 1, 0)
  const solid = setup({ initialStateId: 'open' }, [box])
  solid.walkRight()
  expect(solid.player.tileX).toBe(0)
  expect(solid.sprites()).toEqual(['crate'])

  const pushed = setup({ initialStateId: 'open' }, [{ ...box, properties: { ...box.properties, movement: { pattern: 'push_once' } } }])
  pushed.walkRight()
  expect(pushed.find('box').x).toBe(2)
})
