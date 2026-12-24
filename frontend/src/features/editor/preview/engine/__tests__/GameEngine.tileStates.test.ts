// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import { makeComposedTileset, makeMap, makeObject, makeObjectType, makeTileGroup, PROPS_ID, withRules } from '../../../__tests__/harness/fixtures'
import { resolveObjectTypes } from '../../../model/objectSolidity'
import type { ObjectStateDef } from '../../../model/types'
import { createEngine } from './harness/createEngine'

const state = (id: string, tileIndex: number, collision: ObjectStateDef['collision']): ObjectStateDef => ({ id, name: id, sprite: { tileIndex }, collision })
const switchStates = {
  isStateful: true,
  stateDefs: [state('off', 0, 'passable'), state('on', 2, 'passable')],
  stateTransitions: withRules([{ id: 't', fromStateId: 'off', toStateId: 'on', condition: 'on_touched' }]),
}
const gateStates = { isStateful: true, stateDefs: [state('closed', 1, 'solid')] }

/** The player stands left of a switch, which is followed by a gate. Both tiles are in one solid group. */
function setup(tileOverrides: Record<string, unknown>) {
  const tileset = makeComposedTileset(PROPS_ID, 'Props', ['0,0', '1,0', '2,0'], [
    makeTileGroup('props', 'Props', 'object', 2, 1, ['0,0', '1,0'], { tileOverrides }),
  ], { type: 'object' })
  return createEngine({
    map: makeMap(1, 'Test', { objects: [makeObject('switch', 's', 1, 0), makeObject('gate', 'g', 2, 0)] }),
    objectTypes: resolveObjectTypes([makeObjectType('s', 'Switch', 0), makeObjectType('g', 'Gate', 1)], [tileset]),
    images: { [`${PROPS_ID}:0`]: 'off', [`${PROPS_ID}:1`]: 'gate', [`${PROPS_ID}:2`]: 'on' },
  })
}

it('TESS-273: each object uses the states of its own tile', () => {
  const { advance, drawn, find, player, press } = setup({ 1: switchStates, 2: gateStates })
  const sprites = () => drawn().map(({ name }) => name).filter((name) => name !== 'player')
  expect(sprites()).toEqual(['off', 'gate'])
  press('d')
  advance(2)
  expect(player.tileX).toBe(1)
  expect(find('switch').properties.currentState).toBe('on')
  expect(sprites()).toEqual(['on', 'gate'])
})

it('TESS-273: a placed object follows a later change of the states', () => {
  const { advance, player, press } = setup({ 1: { ...switchStates, stateDefs: [state('off', 0, 'solid'), state('on', 2, 'solid')] } })
  press('d')
  advance(2)
  expect(player.tileX).toBe(0)
})
