// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { GameMap, MapObject, ObjectType } from '../../../model/types'
import { createEngine, groupMap, TILE } from './harness/createEngine'

const FRAME = 0.02
/** Smaller than a tile, so that the box and its upper left corner can be in different cells. */
const BOX = { offsetX: 2, offsetY: 6, width: 12, height: 10 }

const TYPES: ObjectType[] = [
  makeObjectType('item', 'item', 0),
  { ...makeObjectType('spikes', 'spikes', 0), category: 'hazard' },
  { ...makeObjectType('wideSpikes', 'wideSpikes', 0, 2), category: 'hazard' },
]

function object(id: string, type: string, x: number, y: number, properties: Record<string, unknown> = {}): MapObject {
  const base = makeObject(id, type, x, y)
  return { ...base, properties: { ...base.properties, ...properties } }
}

const rupees = (id: string, x: number, y: number, lootAmount: number, properties: Record<string, unknown> = {}) =>
  object(id, 'item', x, y, { interaction: { type: 'collect', lootType: 'rupee', lootAmount }, ...properties })

function setup(objects: MapObject[], options: Parameters<typeof createEngine>[0] = {}, map: Partial<GameMap> = {}) {
  const game = createEngine({
    map: makeMap(1, 'Test', { width: 10, height: 10, objects, ...map }), objectTypes: TYPES, player: { collisionBox: BOX }, ...options,
  })
  const fire = vi.spyOn(game.engine as unknown as { fireTrigger: (id?: string | null) => void }, 'fireTrigger')
  return {
    ...game,
    /** Puts the upper left corner of the collision box on the pixel and runs one frame. */
    standAt: (x: number, y: number) => { game.player.setPosition(x, y); game.advance(FRAME) },
    sent: () => fire.mock.calls.flatMap(([id]) => id ?? []),
    ids: () => game.engine['map'].objects.map(({ id }) => id),
    rupees: () => game.state.inventory.rupees,
    health: () => game.state.health.currentHalfHearts,
  }
}

describe('collectibles', () => {
  // The hitbox has 8 px in the middle of the cell 5,5: from 84 to 92. The box of the player has 12x10 px.
  it.each([
    ['left', 72, 84], ['right', 92, 84], ['top', 84, 74], ['bottom', 84, 92],
  ])('are not collected when the box only reaches the %s border of the hitbox', (side, x, y) => {
    const { rupees: count, standAt } = setup([rupees('a', 5, 5, 1)])
    standAt(x, y)
    expect(count()).toBe(0)
    const inside = { left: [x + 0.5, y], right: [x - 0.5, y], top: [x, y + 0.5], bottom: [x, y - 0.5] }[side]!
    standAt(inside[0], inside[1])
    expect(count()).toBe(1)
  })

  it('have a smaller hitbox on a map with small tiles', () => {
    const { rupees: count, standAt } = setup([rupees('a', 5, 5, 1)], {}, { tileWidth: 4, tileHeight: 4 })
    standAt(24, 20)
    expect(count()).toBe(0)
    standAt(23.5, 20)
    expect(count()).toBe(1)
  })

  it('are collected one per frame, the topmost first', () => {
    const { ids, rupees: count, standAt, advance } = setup([rupees('low', 5, 5, 1), rupees('high', 5, 5, 10)])
    standAt(80, 80)
    expect([count(), ids()]).toEqual([10, ['low']])
    advance(FRAME)
    expect([count(), ids()]).toEqual([11, []])
    advance(1)
    expect(count()).toBe(11)
  })

  it('skip hidden objects, but not objects of an unknown type', () => {
    const { rupees: count, standAt } = setup([
      { ...rupees('unknown', 5, 5, 1), objectTypeId: 'missing' }, rupees('hidden', 5, 5, 10, { visible: false }),
    ])
    standAt(80, 80)
    expect(count()).toBe(1)
  })

  it('send only the trigger of their emitter', () => {
    const interaction = { type: 'collect' as const, lootType: 'rupee' }
    const { sent, standAt } = setup([
      rupees('touched', 5, 5, 1, { emitter: { triggerId: 'touched', condition: 'on_touched' }, interaction }),
      rupees('collected', 8, 5, 1, { emitter: { triggerId: 'collected', condition: 'on_collected' }, interaction }),
    ])
    standAt(80, 80)
    expect(sent()).toEqual(['touched'])
    standAt(128, 80)
    expect(sent()).toEqual(['touched', 'collected'])
  })

  it('are collected only after their first touch when the player stands beside them', () => {
    const { ids, sent, standAt } = setup([rupees('a', 5, 5, 1, { emitter: { triggerId: 'touched', condition: 'on_touched' } })],
      { player: { collisionBox: { offsetX: 0, offsetY: 0, width: 4, height: 4 } } })
    // The player stands in the cell, but right of the hitbox.
    standAt(92, 84)
    expect([sent(), ids()]).toEqual([['touched'], ['a']])
    standAt(84, 84)
    expect([sent(), ids()]).toEqual([['touched'], []])
  })

  it.each([
    ['several at once', { lootType: 'rupee', lootAmount: 2 }, 2],
    ['one without an amount', { lootType: 'rupee' }, 1],
    ['nothing without an item', {}, 0],
  ])('give %s and disappear', (_name, interaction, expected) => {
    const { ids, rupees: count, standAt } = setup([object('a', 'item', 5, 5, { interaction: { type: 'collect', ...interaction } })])
    standAt(80, 80)
    expect([count(), ids()]).toEqual([expected, []])
  })

  it('are used up when they have no effect', () => {
    const { health, ids, standAt } = setup([object('a', 'item', 5, 5, { interaction: { type: 'collect', lootType: 'heart' } })])
    standAt(80, 80)
    expect([health(), ids()]).toEqual([6, []])
  })

  it('stay away after the player comes back to the map', async () => {
    const size = { width: 4, height: 4 }
    const maps = [groupMap(1, 0, 0, { ...size, objects: [rupees('a', 3, 0, 1)] }), groupMap(2, 1, 0, { ...size, objects: [rupees('b', 0, 0, 1)] })]
    const { advance, ids, mapId, press, release, rupees: count, settle } = setup([], { map: maps[0], maps, spawn: { x: 3, y: 0 } })
    const cross = async (key: string, target: number) => {
      press(key)
      for (let step = 0; step < 100 && mapId() !== target; step += 1) {
        advance(FRAME)
        await settle()
      }
      release(key)
      expect(mapId()).toBe(target)
      advance(FRAME)
    }
    await cross('d', 2)
    expect([count(), ids()]).toEqual([2, []])
    await cross('a', 1)
    expect([count(), ids()]).toEqual([2, []])
    await cross('d', 2)
    expect([count(), ids()]).toEqual([2, []])
  })
})

describe('hazards', () => {
  it('TESS-443: hurt only in the cell of the center of the walking area', () => {
    const { health, standAt } = setup([object('a', 'spikes', 5, 5)])
    // The box of 12x10 px overlaps the hazard, but its center is in another cell.
    standAt(73.5, 80)
    standAt(80, 74.5)
    standAt(90, 80)
    standAt(80, 91)
    expect(health()).toBe(6)
    standAt(89.5, 90.5)
    expect(health()).toBe(5)
  })

  it('hurt in every cell of a large object', () => {
    const { health, standAt } = setup([object('a', 'wideSpikes', 5, 5)])
    standAt(7 * TILE, 5 * TILE)
    expect(health()).toBe(6)
    standAt(6 * TILE, 5 * TILE)
    expect(health()).toBe(5)
  })

  it('hurt again after 0.8 s, in the frame in which the time is over', () => {
    const { advance, health, player, standAt } = setup([object('a', 'spikes', 5, 5)])
    standAt(80, 80)
    expect([health(), player.invincibleTimer]).toEqual([5, 0.8])
    advance(0.78)
    expect(health()).toBe(5)
    advance(0.04)
    expect(health()).toBe(4)
    expect(player.invincibleTimer).toBeGreaterThan(0.77)
  })

  it('protect the player from another hazard for the same time', () => {
    const { health, standAt } = setup([object('a', 'spikes', 5, 5), object('b', 'spikes', 7, 5, { damageHalfHearts: 3 })])
    standAt(80, 80)
    standAt(112, 80)
    expect(health()).toBe(5)
  })

  it('use only the first one of several in a cell', () => {
    const { health, standAt } = setup([
      object('hidden', 'spikes', 5, 5, { visible: false, damageHalfHearts: 4 }),
      object('low', 'spikes', 5, 5, { damageHalfHearts: 2 }), object('high', 'spikes', 5, 5, { damageHalfHearts: 3 }),
    ])
    standAt(80, 80)
    expect(health()).toBe(4)
  })

  it('protect the player also without damage', () => {
    const { health, player, standAt } = setup([object('a', 'spikes', 5, 5, { damageHalfHearts: 0 })])
    standAt(80, 80)
    expect([health(), player.invincibleTimer]).toEqual([6, 0.8])
  })

  it.each([
    ['the spawn point of the map', { spawnPoint: { x: 7, y: 2 } }, [7 * TILE + 2, 2 * TILE + 6]],
    ['the start of the preview', {}, [TILE + 2, TILE + 6]],
  ])('send the player with full health to %s after lethal damage', (_name, map, expected) => {
    const { health, player, standAt } = setup([object('a', 'spikes', 5, 5, { damageHalfHearts: 9 })], { spawn: { x: 1, y: 1 } }, map)
    standAt(80, 80)
    expect([player.collisionX, player.collisionY]).toEqual(expected)
    expect([health(), player.invincibleTimer]).toEqual([6, 0])
  })
})

describe('order in one frame', () => {
  it('a heart counts before the damage', () => {
    const { health, ids, player, standAt, state } = setup([
      object('spikes', 'spikes', 5, 5), object('heart', 'item', 5, 5, { interaction: { type: 'collect', lootType: 'heart' } }),
    ])
    state.health.currentHalfHearts = 1
    standAt(80, 80)
    expect([health(), ids(), player.collisionX]).toEqual([1, ['spikes'], 80])
  })

  it('a collected or touched object can reveal a hazard, which hurts at once', () => {
    for (const sender of [
      rupees('a', 5, 5, 1, { emitter: { triggerId: 'reveal', condition: 'on_collected' } }), object('a', 'item', 5, 5, { emitter: { triggerId: 'reveal', condition: 'on_touched' } }),
    ]) {
      const { health, standAt } = setup([sender, object('spikes', 'spikes', 5, 5, { visible: false, listener: { triggerId: 'reveal' } })])
      standAt(80, 80)
      expect(health()).toBe(5)
    }
  })

  it('the action key comes before the damage', () => {
    const { health, player, standAt, tap } = setup([
      object('spikes', 'spikes', 5, 5), object('heart', 'item', 6, 5, { interaction: { type: 'collect', lootType: 'heart' } }),
    ])
    player.direction = 'right'
    tap('k')
    standAt(80, 80)
    expect(health()).toBe(5)

    const low = setup([object('spikes', 'spikes', 5, 5), object('heart', 'item', 6, 5, { interaction: { type: 'collect', lootType: 'heart' } })], { spawn: { x: 1, y: 1 } })
    low.state.health.currentHalfHearts = 1
    low.player.direction = 'right'
    low.tap('k')
    low.standAt(80, 80)
    expect([low.health(), low.player.collisionX]).toEqual([1, 80])
  })
})
