// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makeObject, makeObjectType, withRules } from '../../../__tests__/harness/fixtures'
import type { MapObject, ObjectInstanceProperties, ObjectType, PlacedEnemy, TriggerListener } from '../../../model/types'
import { createEngine, groupMap, TILE } from './harness/createEngine'
import { enemy, kind, SWORD } from './harness/enemies'

const stateful = (id: string, tile: number, condition: 'on_interact' | 'on_trigger'): ObjectType => {
  const type = makeObjectType(id, id, tile)
  return {
    ...type,
    config: {
      ...type.config, isStateful: true,
      stateDefs: [
        { id: 'closed', name: 'Closed', sprite: { tileIndex: tile }, collision: 'solid' },
        { id: 'open', name: 'Open', sprite: { tileIndex: tile + 1 }, collision: id === 'chest' ? 'solid' : 'passable' },
      ],
      stateTransitions: withRules([{ id: 't', fromStateId: 'closed', toStateId: 'open', condition }]),
    },
  }
}
const pot = makeObjectType('pot', 'pot', 4)
const TYPES = [stateful('chest', 0, 'on_interact'), stateful('door', 2, 'on_trigger'), { ...pot, config: { ...pot.config, defaultSolid: true } }]

const LOOT: ObjectInstanceProperties['interaction'] = { type: 'collect', lootType: 'rupee', lootAmount: 5 }
const spawnsAfter = (triggerId: string, ...furtherTriggerIds: string[]): TriggerListener => ({ triggerId, furtherTriggerIds, spawns: true })

function object(type: string, x: number, y: number, properties: Partial<ObjectInstanceProperties>): MapObject {
  const base = makeObject(type, type, x, y)
  return { ...base, properties: { ...base.properties, ...properties } }
}

const sender = (x: number, y: number, triggerId: string): PlacedEnemy => ({ ...enemy('slime', x, y), triggerId })

/** The player starts at 0,3 of the first of two maps side by side. */
function setup(objects: MapObject[], { enemies = [] as PlacedEnemy[] } = {}) {
  const maps = [groupMap(1, 0, 0, { objects, enemies }), groupMap(2, 1, 0)]
  const game = createEngine({
    map: maps[0], maps, objectTypes: TYPES, ...SWORD, spawn: { x: 0, y: 3 },
    images: Object.fromEntries(['closed', 'open', 'door', 'passage', 'pot'].map((name, index) => [`${TYPES[0].tilesetId}:${index}`, name])),
    enemyKinds: new Map([['slime', kind({ type: 'stand' }, { returns: 'never' })], ['boss', kind({ type: 'stand' }, { returns: 'on_room_exit' })]]),
  })
  const stand = (x: number, y: number) => {
    game.player.setCollisionPosition(x * TILE, y * TILE)
    game.player.direction = 'right'
  }
  const walkTo = async (key: string, mapId: number) => {
    game.press(key)
    game.advance(0.02)
    await game.settle()
    for (let step = 0; step < 400 && game.mapId() !== mapId; step += 1) game.advance(0.02)
    game.release(key)
    expect(game.mapId()).toBe(mapId)
    game.advance(0.1)
  }
  return {
    ...game,
    stand,
    /** Sends a trigger and waits until an object that appears has landed. */
    fire(triggerId: string) {
      game.engine['fireTrigger'](triggerId)
      game.advance(0.5)
    },
    /** Uses the cell to the right. */
    use(x: number, y: number) {
      stand(x, y)
      game.tap('k')
      game.advance(0.1)
    },
    strikeFrom(x: number, y: number) {
      stand(x, y)
      game.tap('j')
      game.advance(0.7)
    },
    sees: (name: string) => game.drawn().filter((item) => item.name === name).length,
    isSolid: (x: number, y: number) => game.engine['objectCollision'].isSolid(x, y),
    stateOf: (id: string) => game.find(id).properties.currentState ?? 'closed',
    rupees: () => game.state.inventory.rupees,
    die() {
      game.state.takeDamage(99)
      game.engine['handleGameOver']()
    },
    async leaveAndReturn() {
      stand(4, 3)
      await walkTo('d', 2)
      await walkTo('a', 1)
    },
  }
}

describe('TESS-419: an object that spawns', () => {
  it('is not there before: not drawn, not solid, not usable', () => {
    const game = setup([object('chest', 2, 1, { listener: spawnsAfter('go'), interaction: LOOT })])
    expect([game.sees('closed'), game.isSolid(2, 1)]).toEqual([0, false])
    game.use(1, 1)
    expect([game.rupees(), game.stateOf('chest')]).toEqual([0, 'closed'])
    game.press('d')
    game.advance(0.6)
    game.release('d')
    expect(game.player.tileX).toBeGreaterThan(1)
  })

  it('is then a normal solid chest, whose loot does not come back', () => {
    const game = setup([object('chest', 2, 1, { listener: spawnsAfter('go'), interaction: LOOT })])
    game.fire('go')
    expect([game.sees('closed'), game.isSolid(2, 1), game.stateOf('chest')]).toEqual([1, true, 'closed'])
    expect(game.drawn().find(({ name }) => name === 'closed')).toMatchObject({ x: 2 * TILE, y: TILE })
    game.stand(1, 1)
    game.press('d')
    game.advance(0.6)
    game.release('d')
    expect(game.player.tileX).toBe(1)

    game.use(1, 1)
    expect([game.rupees(), game.stateOf('chest')]).toEqual([5, 'open'])
    game.fire('go')
    game.use(1, 1)
    expect([game.rupees(), game.stateOf('chest'), game.sees('open')]).toEqual([5, 'open', 1])
  })

  it('keeps the solidity of an object without states, and does not come back after it was collected', () => {
    const game = setup([object('pot', 2, 1, { listener: spawnsAfter('go'), interaction: LOOT })])
    game.fire('go')
    expect(game.isSolid(2, 1)).toBe(true)
    game.use(1, 1)
    expect([game.rupees(), game.find('pot')]).toEqual([5, undefined])
    game.fire('go')
    expect([game.sees('pot'), game.isSolid(2, 1)]).toEqual([0, false])
  })

  it('is gone after a reset, with its progress, and can spawn again with its loot', () => {
    const game = setup([object('chest', 2, 1, { listener: spawnsAfter('a', 'b'), interaction: LOOT, resetBehavior: 'on_respawn' })])
    game.fire('a')
    game.die()
    game.fire('b')
    expect(game.sees('closed')).toBe(0)
    game.fire('a')
    game.use(1, 1)
    expect(game.rupees()).toBe(5)

    game.die()
    expect([game.sees('closed'), game.sees('open'), game.isSolid(2, 1)]).toEqual([0, 0, false])
    game.fire('b')
    game.fire('a')
    game.use(1, 1)
    expect(game.rupees()).toBe(10)
  })

  it('stays after leaving the map without a reset behavior, also its progress', async () => {
    const game = setup([object('chest', 2, 1, { listener: spawnsAfter('go') }), object('pot', 3, 0, { listener: spawnsAfter('go', 'late') })])
    game.fire('go')
    await game.leaveAndReturn()
    expect([game.sees('closed'), game.sees('pot')]).toEqual([1, 0])
    game.fire('late')
    expect(game.sees('pot')).toBe(1)
  })
})

describe('TESS-419: enemies and other senders together', () => {
  const doorAndChest = (...ids: [string, ...string[]]) => {
    const [triggerId, ...furtherTriggerIds] = ids
    return [object('door', 0, 0, { listener: { triggerId, furtherTriggerIds } }), object('chest', 4, 0, { listener: spawnsAfter(...ids) })]
  }

  it('three enemies with different IDs open a door and spawn a chest after the last defeat', () => {
    const game = setup(doorAndChest('a', 'b', 'c'), { enemies: [sender(3, 1, 'a'), sender(3, 2, 'b'), sender(3, 3, 'c')] })
    const seen = () => [game.stateOf('door'), game.sees('closed')]
    game.strikeFrom(2, 2)
    game.strikeFrom(2, 1)
    game.fire('b')
    expect(seen()).toEqual(['closed', 0])
    game.strikeFrom(2, 3)
    expect(seen()).toEqual(['open', 1])
  })

  it('one strike can send several triggers', () => {
    const game = setup(doorAndChest('a', 'b'), { enemies: [sender(2, 1, 'a'), sender(3, 1, 'b')] })
    game.strikeFrom(1, 1)
    expect([game.stateOf('door'), game.sees('closed')]).toEqual(['open', 1])
  })

  it('the shared trigger of three enemies spawns a chest', () => {
    const game = setup(doorAndChest('won'), { enemies: [1, 2, 3].map((y) => sender(3, y, 'won')) })
    for (const y of [3, 1]) game.strikeFrom(2, y)
    expect(game.sees('closed')).toBe(0)
    game.strikeFrom(2, 2)
    expect(game.sees('closed')).toBe(1)
  })

  it.each([['the switch first', true], ['the enemies first', false]])('a group of enemies counts as one trigger beside a switch: %s', (_case, isSwitchFirst) => {
    const game = setup(doorAndChest('won', 'lever'), { enemies: [sender(2, 1, 'won'), sender(2, 2, 'won')] })
    if (isSwitchFirst) game.fire('lever')
    game.strikeFrom(1, 1)
    expect(game.stateOf('door')).toBe('closed')
    game.strikeFrom(1, 2)
    expect(game.stateOf('door')).toBe(isSwitchFirst ? 'open' : 'closed')
    if (!isSwitchFirst) game.fire('lever')
    expect([game.stateOf('door'), game.sees('closed')]).toEqual(['open', 1])
  })

  it('a group whose enemies partly return is not complete until they are defeated again', async () => {
    const enemies = [sender(2, 1, 'won'), { ...sender(2, 2, 'won'), enemyTypeId: 'boss' }]
    const game = setup(doorAndChest('won', 'lever'), { enemies })
    game.strikeFrom(1, 2)
    await game.leaveAndReturn()
    game.strikeFrom(1, 1)
    game.fire('lever')
    expect(game.stateOf('door')).toBe('closed')
    game.strikeFrom(1, 2)
    expect([game.stateOf('door'), game.sees('closed')]).toEqual(['open', 1])
  })
})
