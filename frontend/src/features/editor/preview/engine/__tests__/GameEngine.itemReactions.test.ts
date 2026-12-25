// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import { makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { ContactReactions } from '../../../model/contactReactions'
import type { Equipment, Loadout } from '../../../model/equipment'
import type { SpriteAction } from '../../../model/spriteActions'
import type { MapObject, ObjectType } from '../../../model/types'
import { createEngine } from './harness/createEngine'

/** Two steps with an active area below the player, in the cell 4,4. */
const step = (id: string) => ({ id, duration: 100, body: null, held: null })
const SWING: SpriteAction = { id: 'swing', name: 'Swing', sequences: { down: { steps: [step('d1'), step('d2')] } } }
const area = { x: 6, y: 16, width: 4, height: 8 }
const set = (id: string, contactTag: string, damage: number): Equipment['actionSets'][number] => ({
  id, name: id, behavior: { type: 'directional_contact', contactTag, damage, contactAreas: { d1: area, d2: area } },
})
const EQUIPMENT: Equipment = {
  revision: 1,
  items: [{ id: 'sword', name: 'Sword', icon: null, actionSetId: 'slash' }, { id: 'stick', name: 'Stick', icon: null, actionSetId: 'poke' }],
  actionSets: [set('slash', 'blade', 2), set('poke', 'blunt', 1)],
}
const LOADOUT: Loadout = {
  actionBindings: ['slash', 'poke'].map((actionSetId) => ({ actionSetId, spriteActionId: 'swing' })), ownedItemIds: ['sword', 'stick'], startingSlots: ['sword', 'stick'],
}

function targetType(reactions: Partial<ContactReactions> | null, isSolid = true): ObjectType {
  const type = makeObjectType('target', 'Target', 0)
  const state = (id: string, collision: 'solid' | 'passable') => ({ id, name: id, sprite: { tileIndex: 0 }, collision })
  type.config = {
    ...type.config, isStateful: true, stateDefs: [state('whole', isSolid ? 'solid' : 'passable'), state('cut', 'passable')],
    ...(reactions && { contactReactions: { hitPoints: 3, defeatStateId: null, responses: [], ...reactions } }),
  }
  return type
}

function setup({ type, properties = {}, others = [], types = [] }: { type: ObjectType; properties?: Partial<MapObject['properties']>; others?: MapObject[]; types?: ObjectType[] }) {
  const target = makeObject('target', 'target', 4, 4)
  Object.assign(target.properties, properties)
  const map = makeMap(1, 'Test', { width: 10, height: 8, objects: [target, ...others], spawnPoint: { x: 4, y: 3 } })
  const game = createEngine({ map, spawn: { x: 4, y: 3 }, equipment: EQUIPMENT, actions: [SWING], player: { loadout: LOADOUT }, objectTypes: [type, ...types] })
  return {
    ...game,
    map,
    use: (key: 'j' | 'l') => { game.tap(key); game.advance(0.24) },
    target: () => game.engine['map'].objects.find(({ id }) => id === 'target'),
    isSolid: () => game.engine['objectCollision'].isSolid(4, 4),
    cues: () => game.engine['cues']['cues'].map(({ kind }) => kind),
  }
}
const DAMAGE: Partial<ContactReactions> = { responses: [{ contactTag: 'blade', type: 'damage' }, { contactTag: 'blunt', type: 'damage' }] }

it('each item deals its own damage, once per use, until the object is gone and the way is free', () => {
  const { use, target, isSolid, press, advance, player, state, map } = setup({ type: targetType(DAMAGE) })
  const before = structuredClone(map)
  const health = state.health.currentHalfHearts
  use('l')
  use('l')
  expect([target()?.id, isSolid()]).toEqual(['target', true])
  use('j')
  expect([target(), isSolid()]).toEqual([undefined, false])
  press('s')
  advance(0.3)
  expect(player.tileY).toBe(4)
  expect([state.health.currentHalfHearts, map]).toEqual([health, before])
})

it('a long frame over both steps hits only once', () => {
  const { engine, tap, advance, target } = setup({ type: targetType(DAMAGE) })
  tap('l')
  advance(0.02)
  engine['update'](5)
  expect(engine['actions'].isRunning).toBe(false)
  expect(target()).toBeDefined()
})

it('cutting an object opens the way, only with the right tag', () => {
  const { use, target, isSolid } = setup({ type: targetType({ responses: [{ contactTag: 'blade', type: 'switch_state', stateId: 'cut' }] }) })
  use('l')
  expect([target()?.properties.currentState, isSolid()]).toEqual([null, true])
  use('j')
  expect([target()?.properties.currentState, isSolid()]).toEqual(['cut', false])
})

it('a switch opens a linked door once with its state change', () => {
  const door = makeObject('door', 'door', 7, 4)
  door.properties.listener = { triggerId: 'gate', targetStateId: 'cut' }
  const { engine, use, find } = setup({
    type: targetType({ responses: [{ contactTag: 'blunt', type: 'switch_state', stateId: 'cut' }] }),
    properties: { emitter: { triggerId: 'gate', condition: 'on_state_change' } }, others: [door], types: [{ ...targetType(null), id: 'door' }],
  })
  const sent: unknown[] = []
  const fireTrigger = engine['fireTrigger'].bind(engine)
  engine['fireTrigger'] = (id, chain) => { sent.push(id); fireTrigger(id, chain) }
  use('l')
  use('l')
  expect([sent, find('door').properties.currentState, engine['objectCollision'].isSolid(7, 4)]).toEqual([['gate'], 'cut', false])
})

it.each<[string, Partial<ContactReactions> | null, boolean, string[]]>([
  ['a hit with an effect', DAMAGE, true, ['hit']],
  ['a passable object with an effect', DAMAGE, false, ['hit']],
  ['a solid object without a reaction', null, true, ['blocked']],
  ['a passable object without a reaction', null, false, []],
])('shows one cue per use: %s', (_case, reactions, isSolid, cues) => {
  const game = setup({ type: targetType(reactions, isSolid) })
  game.tap('l')
  game.advance(0.14)
  expect(game.cues()).toEqual(cues)
  // The second step reaches the same target again.
  game.advance(0.3)
  expect(game.cues()).toEqual([])
})

it('an object that ignores the item does not react as if it was touched or collected', () => {
  const { engine, use, target } = setup({ type: targetType(null, false), properties: { interaction: { type: 'collect', lootType: 'rupee', lootAmount: 5 } as never } })
  const collect = vi.spyOn(engine as unknown as { collectObject: () => void }, 'collectObject')
  use('j')
  expect([target()?.id, collect.mock.calls.length, engine['contacts'].size]).toEqual(['target', 0, 0])
})

it.each([['on_respawn', ['target', 'whole']], ['never', [undefined, undefined]]] as const)('with the reset behavior "%s", a respawn restores the object and its hit points accordingly', (resetBehavior, expected) => {
  const { engine, use, target } = setup({ type: targetType(DAMAGE), properties: { resetBehavior } })
  use('l')
  use('j')
  expect(target()).toBeUndefined()
  engine['handleGameOver']()
  expect([target()?.id, target()?.properties.currentState]).toEqual(expected)
  if (!target()) return
  use('j')
  expect(target()).toBeDefined()
  engine['handleGameOver']()
  use('j')
  expect(target()).toBeDefined()
})
