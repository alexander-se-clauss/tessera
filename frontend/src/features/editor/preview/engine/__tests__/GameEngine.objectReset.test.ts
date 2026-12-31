// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makeEvent, makeObject, makeObjectType, withRules } from '../../../__tests__/harness/fixtures'
import type { MapEvent, MapObject, ObjectInstanceProperties, ObjectType } from '../../../model/types'
import { groupMap } from './harness/buildEngine'
import { startScenario } from './harness/scenario'

const crate: ObjectType = { ...makeObjectType('crate', 'crate', 0), config: { ...makeObjectType('crate', 'crate', 0).config, defaultSolid: true } }
/** Goes through its states one after the other when the player uses it. */
const stateful = (id: string, states: string[]): ObjectType => ({
  ...makeObjectType(id, id, 0),
  config: {
    ...crate.config,
    isStateful: true,
    stateDefs: states.map((state) => ({ id: state, name: state, sprite: { tileIndex: 0 }, collision: 'solid' })),
    stateTransitions: withRules(states.slice(1).map((state, index) => ({ id: state, fromStateId: states[index], toStateId: state, condition: 'on_interact' }))),
  },
})
const spikes: ObjectType = { ...makeObjectType('spikes', 'spikes', 0), category: 'hazard' }

type Reset = ObjectInstanceProperties['resetBehavior']

const object = (id: string, type: string, x: number, y: number, properties: Partial<ObjectInstanceProperties>): MapObject => {
  const base = makeObject(id, type, x, y)
  return { ...base, properties: { ...base.properties, ...properties } }
}

/**
 * The maps A (1) and B (2) are in the dungeon, C (3) is in another group. They are side by side, 7x6 cells.
 * The tests decide what is a neighbor, because the API only answers with maps of the same group.
 *
 * Map A. The player starts at P. The outer cells are free, because a player who walks against the border leaves the map:
 *
 *     . . .     . . . .
 *     . P chest . . . .
 *     . . block . . . .
 *     . . .     . . . .
 *     . . coin  . . . .
 *     . . .     . . . .
 */
function setup({ block, chest, coin, others = [], events }: { block?: Reset; chest?: Reset; coin?: Reset; others?: MapObject[]; events?: MapEvent[] }) {
  const size = { width: 7, height: 6 }
  const a = groupMap(1, 0, 0, { ...size, objects: [
    ...others,
    object('block', 'crate', 2, 2, { movement: { pattern: 'push_once' }, resetBehavior: block }),
    object('chest', 'chest', 2, 1, { interaction: { type: 'collect', lootType: 'rupee', lootAmount: 5 }, resetBehavior: chest }),
    object('coin', 'plain', 2, 4, { interaction: { type: 'collect', lootType: 'rupee', lootAmount: 1 }, resetBehavior: coin }),
  ] })
  const game = startScenario({
    map: a, maps: [a, groupMap(2, 1, 0, size), groupMap(3, 2, 0, { ...size, mapGroupId: 9 })], events, spawn: { x: 1, y: 1 },
    objectTypes: [crate, stateful('chest', ['closed', 'open']), stateful('clock', ['off', 'tick', 'tock', 'done']), spikes, makeObjectType('plain', 'plain', 0)],
  })
  /** Goes up or down to a row in the column of the start. */
  const goToRow = (row: number) => {
    const way = row - game.observe().player.cell.y
    game.walk(way < 0 ? 'up' : 'down', Math.abs(way))
    expect(game.observe().player.cell).toEqual({ x: 1, y: row })
  }
  return {
    ...game,
    rupees: () => game.observe().player.rupees,
    goToRow,
    push: () => {
      goToRow(2)
      game.walk('right')
      expect(game.object('block')).toMatchObject({ x: 3, canBePushed: false })
      game.walk('left')
    },
    openChest: () => { goToRow(1); game.tap('right'); game.act() },
    takeCoin: () => { goToRow(4); game.walk('right'); game.walk('left') },
    /** Goes over the maps and back to the column of the start. */
    async travel(path: ReadonlyArray<'right' | 'left'>) {
      goToRow(3)
      for (const direction of path) {
        const before = game.observe().mapId
        game.walk(direction, 6)
        await game.cross(direction)
        expect(game.observe()).toMatchObject({ mapId: before + (direction === 'right' ? 1 : -1), travel: null })
      }
      game.walk('left', 5)
      expect(game.observe()).toMatchObject({ mapId: 1, player: { cell: { x: 1, y: 3 } } })
    },
  }
}

const TO_B = ['right', 'left'] as const
const TO_C = ['right', 'right', 'left', 'left'] as const

describe('TESS-343: objects go back to how they were placed', () => {
  it.each<[Reset, ReadonlyArray<'right' | 'left'>, number]>([
    ['on_room_exit', TO_B, 2], ['on_room_exit', TO_C, 2], ['on_group_exit', TO_B, 3], ['on_group_exit', TO_C, 2],
    ['never', TO_C, 3], [undefined, TO_C, 3],
  ])('a block with "%s" after %j is in column %i', async (block, path, x) => {
    const game = setup({ block, chest: 'never' })
    game.push()
    await game.travel(path)
    expect(game.object('block')).toMatchObject({ x, canBePushed: x === 2 })
    expect(game.observe().solidCells).toEqual(['2,1', `${x},2`])
  })

  it.each<[Reset, ReadonlyArray<'right' | 'left'>, number]>([
    ['on_group_exit', TO_B, 5], ['on_group_exit', TO_C, 10], ['on_room_exit', TO_B, 10], ['never', TO_C, 5], [undefined, TO_C, 5],
  ])('a chest with "%s" after %j has given %i rupees in total', async (chest, path, total) => {
    const game = setup({ block: 'never', chest })
    game.openChest()
    expect(game.rupees()).toBe(5)
    await game.travel(path)
    // The inventory does not change by itself.
    expect(game.rupees()).toBe(5)
    game.openChest()
    game.openChest()
    expect([game.rupees(), game.object('chest')?.stateId]).toEqual([total, 'open'])
  })

  it('also collected ones, and only those with the setting', async () => {
    const game = setup({ block: 'never', chest: 'on_group_exit', coin: 'on_room_exit' })
    game.takeCoin()
    game.openChest()
    game.push()
    expect([game.object('coin'), game.rupees()]).toEqual([undefined, 6])
    await game.travel(TO_B)
    expect([game.object('coin')?.isPresent, game.object('chest')?.stateId, game.object('block')?.x]).toEqual([true, 'open', 3])
    game.takeCoin()
    expect(game.rupees()).toBe(7)
    expect(game.events()).toEqual([
      { type: 'objectRemoved', mapId: 1, objectId: 'coin' },
      { type: 'objectsReset', mapId: 1, moment: 'on_room_exit', objectIds: ['coin'] },
      { type: 'mapEntered', mapId: 2 },
      { type: 'mapEntered', mapId: 1 },
      { type: 'objectRemoved', mapId: 1, objectId: 'coin' },
    ])
  })

  it('not while the player stays on the map, also after a warp on it has cancelled a crossing', async () => {
    const clock = object('clock', 'clock', 5, 2, { emitter: { triggerId: 'warp', condition: 'on_state_change' } })
    const warp = makeEvent(1, 6, 5, { properties: { activation: 'on_trigger', listener: { triggerId: 'warp' }, destination: { mapId: 1, x: 1, y: 3 } } })
    const game = setup({ block: 'on_room_exit', chest: 'on_group_exit', others: [clock], events: [warp] })
    game.push()
    game.openChest()
    game.goToRow(3)
    game.walk('right', 4)
    game.tap('up')
    game.act()
    // To the border, which takes less time than the clock needs.
    game.walk('right')
    expect(game.observe().travel).toBe('loading')
    // The neighbor has not answered yet when the clock is done.
    game.wait(0.2)
    expect(game.observe().travel).toBe('warping')
    await game.answer()
    game.wait(1)
    expect(game.observe()).toMatchObject({ mapId: 1, travel: null, player: { cell: { x: 1, y: 3 } } })
    expect([game.object('block')?.x, game.object('chest')?.stateId]).toEqual([3, 'open'])
    expect(game.events()).toEqual([{ type: 'triggerSent', triggerId: 'warp' }])
  })

  it('after a respawn, also in the middle of a push', () => {
    // The player gets into them behind the block, before it arrives.
    const trap = makeObject('trap', 'spikes', 2, 2)
    Object.assign(trap.properties, { damageHalfHearts: 99 })
    const game = setup({ block: 'on_respawn', chest: 'on_respawn', others: [trap] })
    game.openChest()
    game.goToRow(2)
    game.walk('right')
    expect(game.events()).toEqual([
      { type: 'runEnded', outcome: 'death' },
      { type: 'objectsReset', mapId: 1, moment: 'on_respawn', objectIds: ['block', 'chest'] },
    ])
    game.wait(1)
    expect(game.object('block')).toMatchObject({ x: 2, canBePushed: true })
    expect([game.object('chest')?.stateId, game.rupees()]).toEqual(['closed', 5])
  })
})
