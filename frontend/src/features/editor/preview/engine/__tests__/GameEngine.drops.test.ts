// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { makeEvent, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import { makeFrame, makeState } from '../../../__tests__/harness/spriteDialog'
import { type Drop, type DropChances, NO_DROPS } from '../../../model/drops'
import type { ContactReactions } from '../../../model/contactReactions'
import type { GameMap, MapEvent, ObjectInstanceProperties, ObjectType, PlacedEnemy } from '../../../model/types'
import type { GameEngineApi } from '../types'
import { MAX_RUPEES } from '../PlayerState'
import { createEngine, groupMap, TILE } from './harness/createEngine'
import { enemy, kind, sprite, SWORD } from './harness/enemies'

const HEART: DropChances = { ...NO_DROPS, heart: 100 }
const MIXED: DropChances = { heart: 25, rupee1: 6, rupee5: 3, rupee10: 1 }

function bush(remains: 'solid' | 'passable' | null, drops: DropChances | null = HEART): ObjectType {
  const type = makeObjectType('bush', 'Bush', 0)
  const state = (id: string, collision: 'solid' | 'passable') => ({ id, name: id, sprite: { tileIndex: 0 }, collision })
  return { ...type, config: {
    ...type.config, isStateful: true, stateDefs: [state('whole', 'solid'), state('cut', remains ?? 'solid')], drops: drops ?? undefined,
    contactReactions: { destructible: true, hitPoints: 1, defeatStateId: remains && 'cut', responses: [{ contactTag: 'blade', type: 'damage' }] },
  } }
}

type Options = {
  enemies?: PlacedEnemy[]
  /** Cells of bushes. */
  bushes?: Array<[number, number, Partial<ObjectInstanceProperties>?]>
  type?: ObjectType
  enemyDrops?: DropChances
  rolls?: number[]
  map?: Partial<GameMap>
  events?: MapEvent[]
  spriteOf?: typeof sprite
}

/** Three maps side by side. The last one is in another group. The tests decide what is a neighbor, not the API. */
function setup({ enemies = [], bushes = [], type = bush(null), enemyDrops = HEART, rolls = [], map = {}, events = [], spriteOf = sprite }: Options) {
  const objects = bushes.map(([x, y, properties]) => {
    const object = makeObject(`bush-${x}-${y}`, 'bush', x, y)
    return { ...object, properties: { ...object.properties, ...properties } }
  })
  const maps = [groupMap(1, 0, 0, { enemies, objects, ...map }), groupMap(2, 1, 0), groupMap(3, 2, 0, { mapGroupId: 9 })]
  const random = vi.fn(() => rolls.shift() ?? 0)
  const game = createEngine({
    map: maps[0], maps, objectTypes: [type], ...SWORD, spawn: { x: 0, y: 3 }, random, events, images: { '1:0': 'tile' },
    enemyKinds: new Map([['slime', kind({ type: 'stand' }, { drops: enemyDrops, sprite: spriteOf })]]),
  })
  return {
    ...game,
    random,
    /** Each pickup with its middle, in cells. */
    loot: () => game.engine['loot'].all.map(({ drop, box }) => [drop.type === 'heart' ? 'heart' : drop.amount, (box.x + 4) / TILE - 0.5, (box.y + 4) / TILE - 0.5]),
    /** Strikes to the right from the cell. */
    strikeFrom(x: number, y: number) {
      game.player.setPosition(x * TILE, y * TILE)
      game.player.direction = 'right'
      game.tap('j')
      game.advance(0.3)
    },
    async walkTo(key: string, mapId: number) {
      game.player.setPosition((key === 'd' ? 4 : 0) * TILE, 3 * TILE)
      game.press(key)
      game.advance(0.02)
      await game.settle()
      for (let step = 0; step < 400 && game.mapId() !== mapId; step += 1) game.advance(0.02)
      game.release(key)
      expect(game.mapId()).toBe(mapId)
      game.advance(0.1)
    },
  }
}

describe('TESS-515: roll', () => {
  it.each([[0.1, 'heart'], [0.25, 1], [0.31, 5], [0.34, 10]])('%f gives one pickup of %s', (roll, expected) => {
    const objects = setup({ bushes: [[2, 1]], type: bush(null, MIXED), rolls: [roll] })
    objects.strikeFrom(1, 1)
    expect(objects.loot()).toEqual([[expected, 2, 1]])
    const enemies = setup({ enemies: [enemy('slime', 2, 1)], enemyDrops: MIXED, rolls: [roll] })
    enemies.strikeFrom(1, 1)
    expect(enemies.loot()).toEqual([[expected, 2, 1]])
  })

  it('can give nothing, and is left out without any chance', () => {
    const unlucky = setup({ bushes: [[2, 1]], type: bush(null, MIXED), rolls: [0.35] })
    unlucky.strikeFrom(1, 1)
    expect([unlucky.loot(), unlucky.random.mock.calls.length]).toEqual([[], 1])
    const none = setup({ bushes: [[2, 1]], type: bush(null, null), enemies: [enemy('slime', 2, 3)], enemyDrops: NO_DROPS })
    none.strikeFrom(1, 1)
    none.strikeFrom(1, 3)
    expect([none.loot(), none.random.mock.calls.length]).toEqual([[], 0])
  })

  it('uses the own chances of a placement', () => {
    const rupee = { ...NO_DROPS, rupee10: 100 }
    const game = setup({
      bushes: [[2, 0], [2, 1, { drops: NO_DROPS }], [2, 2, { drops: rupee }]],
      enemies: [{ ...enemy('slime', 4, 0), drops: rupee }, { ...enemy('slime', 4, 1), drops: NO_DROPS }],
    })
    for (const y of [0, 1, 2]) game.strikeFrom(1, y)
    for (const y of [0, 1]) game.strikeFrom(3, y)
    expect(game.loot()).toEqual([['heart', 2, 0], [10, 2, 2], [10, 4, 0]])
  })

  it('is made by each enemy, also if they share a trigger', () => {
    const game = setup({ enemies: [1, 3].map((y) => ({ ...enemy('slime', 2, y), triggerId: 'won' })) })
    game.strikeFrom(1, 1)
    expect(game.loot()).toEqual([['heart', 2, 1]])
    game.strikeFrom(1, 3)
    expect(game.loot()).toEqual([['heart', 2, 1], ['heart', 2, 3]])
  })

  it('is made once at the defeat, before the enemy has shown its end', () => {
    const dying = { ...sprite, states: [...sprite.states, makeState('die', [{ ...makeFrame(16, 0), duration: 1000 }])] }
    const game = setup({ enemies: [enemy('slime', 2, 1)], spriteOf: dying })
    game.strikeFrom(1, 1)
    expect([game.loot().length, game.engine['enemies'].length]).toEqual([1, 1])
    game.strikeFrom(1, 1)
    game.advance(2)
    expect([game.loot().length, game.engine['enemies'].length, game.random.mock.calls.length]).toEqual([1, 0, 1])
  })

  it('of an enemy is where it was defeated', () => {
    const game = setup({ enemies: [enemy('slime', 4, 1)] })
    game.engine['enemies'][0].setPosition(2.25 * TILE, TILE)
    game.strikeFrom(1, 1)
    expect(game.loot()).toEqual([['heart', 2.25, 1]])
  })

  it('counts again only after the source is back', () => {
    const game = setup({ bushes: [[2, 1, { resetOverride: 'on_respawn' }], [2, 2]], type: bush('passable'), enemies: [{ ...enemy('slime', 2, 3), returns: 'on_respawn' }] })
    const strikeAll = () => { for (const y of [1, 2, 3]) game.strikeFrom(1, y) }
    strikeAll()
    strikeAll()
    expect(game.loot()).toHaveLength(3)
    game.engine['handleGameOver']()
    // A respawn on the same map keeps what is there.
    expect(game.loot()).toHaveLength(3)
    strikeAll()
    expect(game.loot().map(([, , y]) => y)).toEqual([1, 2, 3, 1, 3])
  })
})

describe('TESS-521: two objects of the same tile', () => {
  it.each([['a state', 'passable'], ['nothing', null]] as const)('that leave %s: only the one with the setting is back after leaving the group', async (_name, remains) => {
    const game = setup({ bushes: [[2, 1, { resetOverride: 'on_group_exit' }], [2, 2, { resetOverride: 'never' }]], type: bush(remains) })
    const intact = () => game.engine['map'].objects.filter(({ properties }) => properties.currentState !== 'cut').map(({ id }) => id)
    const solid = () => [1, 2].filter((y) => game.engine['objectCollision'].isSolid(2, y))
    const strikeBoth = () => { for (const y of [1, 2]) game.strikeFrom(1, y) }
    const dropRows = () => game.loot().map(([, , y]) => y)
    expect(intact()).toHaveLength(2)
    strikeBoth()
    expect([intact(), solid(), dropRows()]).toEqual([[], [], [1, 2]])

    // Within the group, nothing comes back or drops again.
    await game.walkTo('d', 2)
    await game.walkTo('a', 1)
    strikeBoth()
    expect([intact(), solid(), dropRows()]).toEqual([[], [], []])

    // Each time that the group is left counts, also from another of its maps.
    for (let round = 0; round < 2; round += 1) {
      await game.walkTo('d', 2)
      await game.walkTo('d', 3)
      await game.walkTo('a', 2)
      await game.walkTo('a', 1)
      expect([intact(), solid(), dropRows()]).toEqual([['bush-2-1'], [1], []])
      strikeBoth()
      strikeBoth()
      expect([intact(), solid(), dropRows()]).toEqual([[], [], [1]])
    }
    expect(game.random).toHaveBeenCalledTimes(4)
  })
})

describe('TESS-526: the default of the tile', () => {
  const intact = (game: ReturnType<typeof setup>) => game.engine['map'].objects.filter(({ properties }) => properties.currentState !== 'cut').map(({ y }) => y)
  const withDefault = (type: ObjectType, changes: Partial<ContactReactions>): ObjectType => ({ ...type, config: { ...type.config, contactReactions: { ...type.config.contactReactions!, ...changes } } })

  it.each([['a state', 'passable'], ['nothing', null]] as const)('brings back older objects that leave %s after a visit to the neighbor, whatever they had stored', async (_name, remains) => {
    const older = ([undefined, 'never', 'on_group_exit'] as const).map((resetBehavior, y): [number, number, Partial<ObjectInstanceProperties>] => [2, y, { resetBehavior }])
    const game = setup({ bushes: older, type: bush(remains) })
    for (let round = 1; round <= 2; round += 1) {
      for (const y of [0, 1, 2, 0, 1, 2]) game.strikeFrom(1, y)
      expect([intact(game), game.loot().length, game.random.mock.calls.length]).toEqual([[], 3, 3 * round])
      await game.walkTo('d', 2)
      await game.walkTo('a', 1)
      expect([intact(game), game.loot()]).toEqual([[0, 1, 2], []])
    }
  })

  it('counts for all objects without an override', async () => {
    const type = withDefault(bush(null), { resetBehavior: 'on_group_exit' })
    const game = setup({ bushes: [[2, 0], [2, 1, { resetOverride: 'on_room_exit' }], [2, 2, { resetOverride: 'never' }]], type })
    for (const y of [0, 1, 2]) game.strikeFrom(1, y)
    await game.walkTo('d', 2)
    await game.walkTo('a', 1)
    expect(intact(game)).toEqual([1])
    await game.walkTo('d', 2)
    await game.walkTo('d', 3)
    await game.walkTo('a', 2)
    await game.walkTo('a', 1)
    expect(intact(game)).toEqual([0, 1])
  })

  it('restores the hit points of a damaged object', async () => {
    const game = setup({ bushes: [[2, 1]], type: withDefault(bush(null), { hitPoints: 2 }) })
    game.strikeFrom(1, 1)
    await game.walkTo('d', 2)
    await game.walkTo('a', 1)
    game.strikeFrom(1, 1)
    expect(intact(game)).toEqual([1])
    game.strikeFrom(1, 1)
    expect(intact(game)).toEqual([])
  })
})

describe('TESS-515: place', () => {
  it('is on passable remains and does not block', () => {
    const game = setup({ bushes: [[2, 1]], type: bush('passable') })
    game.strikeFrom(1, 1)
    expect(game.loot()).toEqual([['heart', 2, 1]])
    game.press('d')
    game.advance(0.6)
    expect(game.player.tileX).toBeGreaterThan(2)
  })

  it('is beside solid remains, where the player can go but does not stand', () => {
    const game = setup({ bushes: [[2, 1]], type: bush('solid') })
    game.strikeFrom(1, 1)
    const [[, x, y]] = game.loot()
    expect(game.engine['objectCollision'].isSolid(2, 1)).toBe(true)
    expect([[1, 0], [1, 2]]).toContainEqual([x, y])
  })

  it('is not behind a hedge that the player cannot pass', () => {
    // Only the cell of the player is free on this side.
    const wall: Array<[number, number]> = [[2, 0], [2, 1], [2, 2], [2, 3], [1, 0], [1, 2], [0, 0], [0, 2]]
    const game = setup({ bushes: wall, type: bush('solid') })
    const add = vi.spyOn(game.engine['loot'], 'add')
    game.strikeFrom(1, 1)
    // The player takes it at once.
    expect(add.mock.calls).toEqual([[{ type: 'heart' }, { x: 1.5 * TILE, y: 1.5 * TILE }]])
    expect(game.loot()).toEqual([])
  })
})

describe('TESS-515: life', () => {
  const withLoot = async (options: Options = {}) => {
    const game = setup({ bushes: [[2, 1]], ...options })
    game.strikeFrom(1, 1)
    expect(game.loot()).toEqual([['heart', 2, 1]])
    return game
  }

  it('has no end while the player stays, also in the menu and in a pause', async () => {
    const game = await withLoot()
    game.player.setPosition(0, 3 * TILE)
    game.advance(120)
    game.tap('Backspace')
    game.advance(1)
    expect(game.engine['menu'].isOpen).toBe(true)
    game.engine.pause()
    game.engine.resume()
    expect(game.loot()).toEqual([['heart', 2, 1]])
  })

  it('ends when the player walks to the next map, and does not come back', async () => {
    const game = await withLoot()
    await game.walkTo('d', 2)
    expect(game.loot()).toEqual([])
    await game.walkTo('a', 1)
    expect(game.loot()).toEqual([])
  })

  it.each([
    ['another map', 2, 0], ['the same map', 1, 1], ['a map that does not exist', 77, 1],
  ])('after a warp to %s', async (_name, mapId, left) => {
    const warp = makeEvent(1, 4, 3, { properties: { activation: 'on_enter', destination: { mapId, x: 0, y: 3 } } })
    const game = await withLoot({ events: [warp] })
    game.player.setPosition(4 * TILE, 3 * TILE)
    game.advance(0.02)
    await game.settle()
    game.advance(0.5)
    expect(game.mapId()).toBe(mapId === 2 ? 2 : 1)
    expect(game.loot()).toHaveLength(left)
  })

  it('stays when the next map cannot be loaded', async () => {
    const game = await withLoot()
    game.request.mockRejectedValue(new Error('offline'))
    game.player.setPosition(4 * TILE, 3 * TILE)
    game.press('d')
    game.advance(0.1)
    await game.settle()
    game.advance(0.5)
    expect(game.mapId()).toBe(1)
    expect(game.loot()).toHaveLength(1)
  })

  it('ends with a respawn at a checkpoint on another map', async () => {
    const game = setup({ bushes: [[2, 1]] })
    const first = game.engine['map']
    await game.walkTo('d', 2)
    game.engine['checkpoint'] = { map: game.engine['map'], position: { x: 0, y: 0 } }
    await game.walkTo('a', 1)
    expect(game.engine['map']).toBe(first)
    game.strikeFrom(1, 1)
    expect(game.loot()).toHaveLength(1)
    game.engine['handleGameOver']()
    expect(game.mapId()).toBe(2)
    expect(game.loot()).toEqual([])
  })

  it('is not part of the map', async () => {
    const game = await withLoot()
    expect(game.engine['map'].objects).toEqual([])
  })
})

it('TESS-515: draws the icon of the project between the objects and the player', () => {
  const icon = (name: string) => ({ name, width: 8, height: 8 }) as unknown as HTMLCanvasElement
  const map = groupMap(1, 0, 0, { objects: [makeObject('bush', 'bush', 2, 1)] })
  const type = bush('passable', { ...NO_DROPS, rupee5: 100 })
  const game = createEngine({ map, objectTypes: [type], ...SWORD, spawn: { x: 1, y: 1 }, images: { [`${type.tilesetId}:0`]: 'bush' }, hudIcons: { rupee: icon('rupee') } })
  game.player.direction = 'right'
  game.tap('j')
  game.advance(0.3)
  // The HUD is drawn after the map.
  expect(game.drawn().slice(0, 3).map(({ name }) => name)).toEqual(['bush', 'rupee', 'player'])
})

describe('TESS-516: collecting', () => {
  const HEART_PICKUP = { type: 'heart' } as const
  const rupees = (amount: 1 | 5 | 10) => ({ type: 'rupee', amount }) as const

  /** The player at 0,0 and pickups to the right of it. */
  function withPickups(drops: Array<[Drop, number]>) {
    const play = vi.fn()
    const game = createEngine({ map: groupMap(1, 0, 0), spawn: { x: 0, y: 0 }, api: { sounds: { play } as unknown as GameEngineApi['sounds'] } })
    for (const [drop, column] of drops) game.engine['loot'].add(drop, { x: (column + 0.5) * TILE, y: TILE / 2 })
    return {
      ...game,
      left: () => game.engine['loot'].all.length,
      sounds: () => play.mock.calls.map(([cue]) => cue).filter((cue) => cue === 'heart' || cue === 'rupee'),
      walk() {
        game.press('d')
        game.advance(0.7)
        game.release('d')
        game.advance(1)
      },
    }
  }
  /** What the HUD shows for a player with these values. */
  function hudWith(count: number, halfHearts = 6) {
    const { state, hud } = withPickups([])
    state.inventory.rupees = count
    state.health.currentHalfHearts = halfHearts
    return hud().pixels
  }

  it.each([1, 5, 10] as const)('adds %i rupees once, without the action key, and the HUD shows it', (amount) => {
    const game = withPickups([[rupees(amount), 2]])
    game.state.inventory.rupees = 20
    game.advance(0.5)
    expect([game.state.inventory.rupees, game.left()]).toEqual([20, 1])
    game.walk()
    expect([game.state.inventory.rupees, game.left(), game.sounds()]).toEqual([20 + amount, 0, ['rupee']])
    expect(game.hud().pixels).toEqual(hudWith(20 + amount))
  })

  it.each([[2, 4], [4, 6], [5, 6], [6, 6]])('a heart brings %i half hearts to %i and is gone', (before, after) => {
    const game = withPickups([[HEART_PICKUP, 2]])
    game.state.health.currentHalfHearts = before
    game.walk()
    expect([game.state.health.currentHalfHearts, game.left()]).toEqual([after, 0])
    expect(game.sounds()).toEqual(before < 6 ? ['heart'] : [])
    expect(game.hud().pixels).toEqual(hudWith(0, after))
  })

  it('takes rupees away also when the player can carry no more', () => {
    const game = withPickups([[rupees(10), 1], [rupees(5), 2]])
    game.state.inventory.rupees = MAX_RUPEES - 4
    game.walk()
    expect([game.state.inventory.rupees, game.left(), game.sounds()]).toEqual([MAX_RUPEES, 0, ['rupee']])
  })

  it('takes several pickups in one place at once, with one sound', () => {
    const game = withPickups([[rupees(5), 2], [rupees(1), 2], [HEART_PICKUP, 2], [rupees(10), 6]])
    game.state.health.currentHalfHearts = 1
    game.walk()
    expect([game.state.inventory.rupees, game.state.health.currentHalfHearts, game.left(), game.sounds()]).toEqual([6, 3, 1, ['heart']])
  })

  it('works for what a strike has left', () => {
    const game = setup({ bushes: [[2, 1]], type: bush('passable', { ...NO_DROPS, rupee10: 100 }) })
    game.strikeFrom(1, 1)
    game.press('d')
    game.advance(0.5)
    expect([game.state.inventory.rupees, game.loot()]).toEqual([10, []])
  })
})
