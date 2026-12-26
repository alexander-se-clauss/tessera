// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makeObject, makeObjectType, withRules } from '../../../__tests__/harness/fixtures'
import type { MapObject, ObjectInstanceProperties, ObjectType } from '../../../model/types'
import { createEngine, groupMap } from './harness/createEngine'

const FRAME = 0.02
const crate: ObjectType = { ...makeObjectType('crate', 'crate', 0), config: { ...makeObjectType('crate', 'crate', 0).config, defaultSolid: true } }
const chest: ObjectType = {
  ...makeObjectType('chest', 'chest', 0),
  config: {
    ...crate.config,
    isStateful: true,
    stateDefs: ['closed', 'open'].map((id) => ({ id, name: id, sprite: { tileIndex: 0 }, collision: 'solid' })),
    stateTransitions: withRules([{ id: 't', fromStateId: 'closed', toStateId: 'open', condition: 'on_interact' }]),
  },
}

type Reset = ObjectInstanceProperties['resetBehavior']

const object = (id: string, type: string, x: number, y: number, properties: Partial<ObjectInstanceProperties>): MapObject => {
  const base = makeObject(id, type, x, y)
  return { ...base, properties: { ...base.properties, ...properties } }
}

/**
 * The maps A (1) and B (2) are in the dungeon, C (3) is in another group. They are side by side, 5x4 cells.
 * The tests decide what is a neighbor, because the API only answers with maps of the same group.
 */
function setup(block: Reset, loot: Reset, plainLoot?: Reset) {
  const a = groupMap(1, 0, 0, { objects: [
    object('block', 'crate', 1, 1, { movement: { pattern: 'push_once' }, resetBehavior: block }),
    object('chest', 'chest', 1, 0, { interaction: { type: 'collect', lootType: 'rupee', lootAmount: 5 }, resetBehavior: loot }),
    object('coin', 'plain', 1, 3, { interaction: { type: 'collect', lootType: 'rupee', lootAmount: 1 }, resetBehavior: plainLoot }),
  ] })
  const maps = [a, groupMap(2, 1, 0), groupMap(3, 2, 0, { mapGroupId: 9 })]
  const game = createEngine({ map: a, maps, objectTypes: [crate, chest, makeObjectType('plain', 'plain', 0)] })
  const act = (x: number, y: number) => {
    game.player.setCollisionPosition(x * 16, y * 16)
    game.player.direction = 'right'
    game.tap('k')
    game.advance(FRAME)
  }
  return {
    ...game,
    rupees: () => game.state.inventory.rupees,
    has: (id: string) => game.engine['map'].objects.some((candidate) => candidate.id === id),
    push: () => {
      game.player.setCollisionPosition(0, 16)
      expect(game.engine['tryPushBlock'](game.find('block'), 'right')).toBe(true)
      game.advance(0.4)
      expect(game.find('block')).toMatchObject({ x: 2, properties: { movement: null } })
    },
    openChest: () => act(0, 0),
    takeCoin: () => act(0, 3),
    async go(...path: Array<'east' | 'west'>) {
      for (const direction of path) {
        const before = game.mapId()
        game.player.setCollisionPosition(direction === 'east' ? 64 : 0, 32)
        const key = direction === 'east' ? 'd' : 'a'
        game.press(key)
        game.advance(FRAME)
        await game.settle()
        game.release(key)
        game.advance(1)
        expect(game.mapId()).toBe(before + (direction === 'east' ? 1 : -1))
      }
    },
  }
}

const TO_B = ['east', 'west'] as const
const TO_C = ['east', 'east', 'west', 'west'] as const

describe('TESS-343: objects go back to how they were placed', () => {
  it.each<[Reset, readonly ('east' | 'west')[], number]>([
    ['on_room_exit', TO_B, 1], ['on_room_exit', TO_C, 1], ['on_group_exit', TO_B, 2], ['on_group_exit', TO_C, 1],
    ['never', TO_C, 2], [undefined, TO_C, 2],
  ])('a block with "%s" after %j is in column %i', async (reset, path, x) => {
    const game = setup(reset, 'never')
    game.push()
    await game.go(...path)
    expect(game.find('block')).toMatchObject({ x, properties: { movement: x === 1 ? { pattern: 'push_once' } : null } })
    expect(game.engine['objectCollision'].isSolid(1, 1)).toBe(x === 1)
  })

  it.each<[Reset, readonly ('east' | 'west')[], number]>([
    ['on_group_exit', TO_B, 5], ['on_group_exit', TO_C, 10], ['on_room_exit', TO_B, 10], ['never', TO_C, 5], [undefined, TO_C, 5],
  ])('a chest with "%s" after %j has given %i rupees in total', async (reset, path, total) => {
    const game = setup('never', reset)
    game.openChest()
    expect(game.rupees()).toBe(5)
    await game.go(...path)
    // The inventory does not change by itself.
    expect(game.rupees()).toBe(5)
    game.openChest()
    game.openChest()
    expect([game.rupees(), game.find('chest').properties.currentState]).toEqual([total, 'open'])
  })

  it('also collected ones, and only those with the setting', async () => {
    const game = setup('never', 'on_group_exit', 'on_room_exit')
    game.takeCoin()
    game.openChest()
    game.push()
    expect([game.has('coin'), game.rupees()]).toEqual([false, 6])
    await game.go(...TO_B)
    expect([game.has('coin'), game.find('chest').properties.currentState, game.find('block').x]).toEqual([true, 'open', 2])
    game.takeCoin()
    expect(game.rupees()).toBe(7)
  })

  it('not while the player stays on the map, also after a cancelled crossing', async () => {
    const game = setup('on_room_exit', 'on_group_exit')
    game.push()
    game.openChest()
    game.player.setCollisionPosition(64, 32)
    game.press('d')
    game.advance(FRAME)
    expect(game.engine['pendingTransition']).toBe(true)
    game.engine['cancelCrossing']()
    game.release('d')
    await game.settle()
    // A jump on the same map.
    game.player.setCollisionPosition(0, 32)
    game.advance(1)
    expect([game.mapId(), game.find('block').x, game.find('chest').properties.currentState]).toEqual([1, 2, 'open'])
  })

  it('after a respawn, also in the middle of a push', () => {
    const game = setup('on_respawn', 'on_respawn')
    game.openChest()
    game.player.setCollisionPosition(0, 16)
    expect(game.engine['tryPushBlock'](game.find('block'), 'right')).toBe(true)
    game.state.takeDamage(99)
    game.engine['handleGameOver']()
    game.advance(1)
    expect([game.find('block').x, game.find('chest').properties.currentState, game.rupees()]).toEqual([1, 'closed', 5])
  })
})
