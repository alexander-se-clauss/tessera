// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import { makeFrame, makeState } from '../../../__tests__/harness/spriteDialog'
import type { Equipment } from '../../../model/equipment'
import type { SpriteAction } from '../../../model/spriteActions'
import type { EnemyMovement, GameMap, PlacedEnemy, PlayerConfig, TileCell } from '../../../model/types'
import { OVERLAY_COLORS } from '../CombatOverlay'
import type { EnemyKind } from '../EnemyEntity'
import { createEngine, groupMap, TILE } from './harness/createEngine'
import { enemy, kind } from './harness/enemies'

const SIZE = { width: 10, height: 8 }
const FRAME = 0.02
/** An actor stops up to one pixel before an obstacle. */
const expectStopAt = (value: number, limit: number) => {
  expect(value).toBeLessThan(limit + 1e-6)
  expect(value).toBeGreaterThan(limit - 1 / TILE)
}
const patrol = (axis: 'horizontal' | 'vertical'): EnemyMovement => ({ type: 'patrol', axis, distance: 5 })
const solid = (...cells: Array<[number, number]>): TileCell[] => cells.map(([x, y]) => ({ x, y, tilesetId: null, tileIndex: 0 }))
const spikes = { ...makeObjectType('spikes', 'spikes', 0), category: 'hazard' as const }
const crate = makeObjectType('crate', 'crate', 0)
const TYPES = [spikes, { ...crate, config: { ...crate.config, defaultSolid: true } }]

/** Swings to all sides, two cells far, with two active steps. */
const step = (id: string) => ({ id, duration: 100, body: null, held: null })
const SWING: SpriteAction = {
  id: 'swing', name: 'Swing',
  sequences: { right: { steps: [step('r1'), step('r2')] }, down: { steps: [step('d1')] }, left: { steps: [step('l1')] }, up: { steps: [step('u1')] } },
}
const area = { x: 16, y: 0, width: 32, height: 16 }
const EQUIPMENT: Equipment = {
  revision: 1, items: [{ id: 'sword', name: 'Sword', icon: null, actionSetId: 'slash' }],
  actionSets: [{ id: 'slash', name: 'Slash', behavior: { type: 'directional_contact', contactTag: 'blade', damage: 2, contactAreas: { r1: area, r2: area } } }],
}
const LOADOUT = { actionBindings: [{ actionSetId: 'slash', spriteActionId: 'swing' }], ownedItemIds: ['sword'], startingSlots: ['sword', null] as [string, null] }

type Setup = {
  enemies: PlacedEnemy[]
  kinds?: Record<string, Partial<EnemyKind>>
  spawn?: { x: number; y: number }
  player?: Partial<PlayerConfig>
  map?: Partial<GameMap>
  collision?: TileCell[]
  maps?: GameMap[]
}

/** The type "slime" hurts by one half heart. "wall" only blocks. */
function setup({ enemies, kinds = {}, spawn = { x: 3, y: 3 }, player, map, collision = [], maps = [] }: Setup) {
  const stand: EnemyMovement = { type: 'stand' }
  const all: Record<string, Partial<EnemyKind>> = { slime: { touchDamage: 1 }, wall: {}, ...kinds }
  const game = createEngine({
    map: maps[0] ?? makeMap(1, 'Test', { ...SIZE, enemies, ...map }, { collision }), maps, spawn, objectTypes: TYPES, equipment: EQUIPMENT, actions: [SWING],
    enemyKinds: new Map(Object.entries(all).map(([id, changes]) => [id, kind(changes.movement ?? stand, changes)])), player: { loadout: LOADOUT, ...player },
  })
  const { engine } = game
  return {
    ...game,
    health: () => game.state.health.currentHalfHearts,
    at: () => [game.player.collisionX / TILE, game.player.collisionY / TILE],
    enemies: () => engine['enemies'],
    ids: () => engine['enemies'].map(({ id }) => id),
    enemyAt: () => [engine['enemies'][0].collisionX / TILE, engine['enemies'][0].collisionY / TILE],
    outcomes: () => engine['cues']['cues'].map(({ kind: outcome }) => outcome),
    strike: (seconds = 0.22) => { game.tap('j'); game.advance(seconds) },
  }
}

describe('blocking', () => {
  it('stops the player at an enemy, also while the player is invincible', () => {
    const game = setup({ enemies: [enemy('wall', 5, 3)] })
    game.press('d')
    game.advance(2)
    expectStopAt(game.at()[0], 4)
    game.player.invincibleTimer = 5
    game.advance(1)
    expectStopAt(game.at()[0], 4)
  })

  it('stops an enemy at the player, and a patrolling one turns around', () => {
    const game = setup({ enemies: [enemy('guard', 0, 3, 'right')], kinds: { guard: { movement: patrol('horizontal') } } })
    let farthest = 0
    for (let time = 0; time < 2; time += FRAME) {
      game.advance(FRAME)
      farthest = Math.max(farthest, game.enemyAt()[0])
    }
    expectStopAt(farthest, 2)
    expect(game.enemyAt()[0]).toBeLessThan(1)
    expect(game.at()).toEqual([3, 3])
  })

  it('does not hold actors that overlap, and blocks again when they are apart', () => {
    const game = setup({ enemies: [enemy('wall', 5, 3)] })
    game.player.setCollisionPosition(4.5 * TILE, 3 * TILE)
    game.press('a')
    game.advance(0.5)
    game.release('a')
    expect(game.at()[0]).toBeLessThan(4)
    game.press('d')
    game.advance(1)
    expectStopAt(game.at()[0], 4)
  })

  it('lets enemies walk through each other', () => {
    const game = setup({ enemies: [enemy('guard', 0, 6, 'right'), enemy('wall', 2, 6)], kinds: { guard: { movement: patrol('horizontal') } } })
    game.advance(2)
    expect(game.enemyAt()[0]).toBeGreaterThan(3.5)
  })
})

describe('touch', () => {
  it('hurts once per invincible time, and again as long as the contact goes on', () => {
    const game = setup({ enemies: [enemy('slime', 4, 3)], player: { invincibleDuration: 1 }, collision: solid([2, 3]) })
    // The start is moved away from the enemy.
    game.player.setCollisionPosition(3 * TILE, 3 * TILE)
    game.advance(FRAME)
    expect(game.health()).toBe(5)
    game.advance(0.9)
    expect(game.health()).toBe(5)
    game.advance(0.2)
    expect(game.health()).toBe(4)
  })

  it('counts when the enemy walks against a standing player, also in a long frame', () => {
    const game = setup({ enemies: [enemy('bat', 0, 3, 'right')], kinds: { bat: { touchDamage: 3, movement: patrol('horizontal'), moveSpeed: 20 } }, spawn: { x: 1, y: 6 } })
    game.player.setCollisionPosition(1.5 * TILE, 3 * TILE)
    game.engine['update'](0.1)
    expect(game.health()).toBe(3)
    // It was already on its way back.
    expect(game.enemyAt()[0]).toBeLessThan(0.4)
  })

  it('has no effect without damage', () => {
    const game = setup({ enemies: [enemy('wall', 5, 3)] })
    game.press('d')
    game.advance(1)
    expect([game.health(), game.player.invincibleTimer, game.player.isShifted]).toEqual([6, 0, false])
  })

  it('ends an action of the player', () => {
    const game = setup({ enemies: [enemy('slime', 6, 6), enemy('bat', 3, 0, 'down')], kinds: { bat: { touchDamage: 1, movement: patrol('vertical'), moveSpeed: 10 } } })
    game.strike(FRAME)
    expect(game.engine['actions'].isRunning).toBe(true)
    game.advance(0.2)
    expect(game.health()).toBe(5)
    expect(game.engine['actions'].isRunning).toBe(false)
  })
})

describe('shift', () => {
  const cases: Array<[key: string, dx: number, dy: number, facing: string]> = [['d', 1, 0, 'right'], ['a', -1, 0, 'left'], ['s', 0, 1, 'down'], ['w', 0, -1, 'up']]

  it.each(cases)('moves the player back by half a tile and keeps the facing: %s', (key, dx, dy, facing) => {
    const game = setup({ enemies: [enemy('slime', 3 + dx * 2, 3 + dy * 2)] })
    game.press(key)
    while (game.health() === 6) game.advance(FRAME)
    const hitAt = game.at()
    expect(game.player.isShifted).toBe(true)
    game.advance(0.04)
    expect(game.player.direction).toBe(facing)
    expect(game.drawn().find(({ name }) => name === 'player')?.inverted).toBe(true)
    const between = game.at()
    expect(Math.abs(between[0] - hitAt[0]) + Math.abs(between[1] - hitAt[1])).toBeCloseTo(0.2)
    game.release(key)
    game.advance(0.2)
    expect(game.at()[0] - hitAt[0]).toBeCloseTo(-dx / 2)
    expect(game.at()[1] - hitAt[1]).toBeCloseTo(-dy / 2)
    expect(game.player.direction).toBe(facing)
  })

  /** The player stands at 3,3 to the left of a slime. */
  function hit(options: Partial<Setup> = {}) {
    const game = setup({ enemies: [], ...options, spawn: { x: 8, y: 7 } })
    const x = options.spawn?.x ?? 3
    game.engine['setEnemies'](game.engine['createEnemies']({ ...game.engine['map'], enemies: [enemy('slime', x + 1, 3), ...(options.enemies ?? [])] }))
    game.player.setCollisionPosition(x * TILE, 3 * TILE)
    return game
  }

  it('stops at a wall, a solid object, another enemy and the border', () => {
    for (const options of [
      { collision: solid([2, 3]) }, { map: { objects: [makeObject('c', 'crate', 2, 3)] } }, { enemies: [enemy('wall', 2, 3)] }, { spawn: { x: 0, y: 3 } },
    ]) {
      const game = hit(options)
      const before = game.at()
      game.advance(0.3)
      expect([game.health(), game.at(), game.player.isShifted, game.mapId()]).toEqual([5, before, false, 1])
    }
  })

  it('is as long in long frames', () => {
    const game = hit()
    for (let frame = 0; frame < 3; frame += 1) game.engine['update'](0.1)
    expect(game.at()).toEqual([2.5, 3])
  })

  it('does not let the player act, and drops the presses', () => {
    const game = hit()
    game.advance(FRAME)
    game.tap('j')
    game.press('s')
    game.advance(0.08)
    expect(game.at()[1]).toBe(3)
    expect(game.engine['actions'].isRunning).toBe(false)
    game.release('s')
    game.advance(0.1)
    expect(game.engine['actions'].isRunning).toBe(false)
  })

  it('waits while the menu is open', () => {
    const game = hit()
    game.advance(0.04)
    const [x] = game.at()
    game.tap('Backspace')
    game.advance(1)
    expect(game.at()[0]).toBe(x)
    game.tap('Backspace')
    game.advance(0.2)
    expect(game.at()[0]).toBeCloseTo(2.5)
  })

  it('cancels a change of the map', async () => {
    const maps = [groupMap(1, 0, 0, { ...SIZE, enemies: [enemy('bat', 9, 0, 'down')] }), groupMap(2, 1, 0, SIZE)]
    const game = setup({ enemies: [], maps, spawn: { x: 9, y: 3 }, kinds: { bat: { touchDamage: 1, movement: patrol('vertical'), moveSpeed: 20 } } })
    game.press('d')
    game.engine['update'](0.1)
    game.engine['update'](0.1)
    await game.settle()
    expect([game.health(), game.mapId(), game.engine['activeTransition'], game.engine['pendingTransition']]).toEqual([5, 1, null, false])
  })

  it('lets go of a pushed block, which goes on', () => {
    const block = makeObject('block', 'crate', 4, 3)
    block.properties = { ...block.properties, movement: { pattern: 'push_once' } }
    const game = setup({ enemies: [], map: { objects: [block] }, player: { pushDuration: 0.5 } })
    game.press('d')
    game.advance(0.1)
    expect(game.engine['activeSlide']?.hasPlayer).toBe(true)
    game.engine['setEnemies'](game.engine['createEnemies']({ ...game.engine['map'], enemies: [enemy('slime', 3, 2)] }))
    game.release('d')
    game.advance(1)
    expect([game.health(), game.find('block').x]).toEqual([5, 5])
    expect(game.at()[1]).toBeCloseTo(3.5)
  })

  it('does not happen with a hazard', () => {
    const game = setup({ enemies: [], map: { objects: [makeObject('s', 'spikes', 4, 3)] } })
    game.player.setCollisionPosition(4 * TILE, 3 * TILE)
    game.advance(0.2)
    expect([game.health(), game.at()]).toEqual([5, [4, 3]])
  })
})

describe('invincible time and flashes', () => {
  it.each([[undefined, 0.8], [null, 0.8], [2, 2], [0.2, 0.2], [5, 5]])('with %s lasts %s s with three fixed flashes', (invincibleDuration, seconds) => {
    const game = setup({ enemies: [], map: { objects: [makeObject('s', 'spikes', 4, 3)] }, player: { invincibleDuration } })
    game.player.setCollisionPosition(4 * TILE, 3 * TILE)
    game.advance(0.001)
    expect(game.player.invincibleTimer).toBe(seconds)
    game.player.setCollisionPosition(3 * TILE, 3 * TILE)
    expect(game.player.isShifted).toBe(false)
    for (let frame = 0; frame <= 30; frame++) {
      const player = game.drawn().find(({ name }) => name === 'player')
      expect(player).toBeDefined()
      expect(!!player?.inverted).toBe(frame < 30 && frame % 10 < 5)
      expect(game.player.invincibleTimer).toBeCloseTo(Math.max(0, seconds - frame / 100))
      game.advance(0.01)
    }
    game.advance(Math.max(0, seconds - 0.31))
    expect(game.player.invincibleTimer).toBeCloseTo(0)
  })

  it('also protects against a hazard directly after an enemy', () => {
    const game = setup({ enemies: [enemy('slime', 5, 3)], map: { objects: [makeObject('s', 'spikes', 3, 3)] }, spawn: { x: 1, y: 1 } })
    game.player.setCollisionPosition(4 * TILE, 3 * TILE)
    game.advance(0.7)
    expect(game.health()).toBe(5)
    game.player.setCollisionPosition(3 * TILE, 3 * TILE)
    game.advance(0.2)
    expect(game.health()).toBe(4)
  })
})

describe('hits', () => {
  const face = (game: ReturnType<typeof setup>) => { game.player.direction = 'right' }

  it('take hit points once per strike, separately for each enemy, and defeat with the rest', () => {
    const game = setup({ enemies: [enemy('ogre', 4, 3), enemy('ogre', 0, 0)], kinds: { ogre: { hitPoints: 5 } } })
    face(game)
    game.strike(2 * FRAME)
    expect(game.outcomes()).toEqual(['hit'])
    expect(game.drawn().some(({ inverted }) => inverted)).toBe(true)
    game.advance(0.3)
    expect(game.enemies().map((one) => one['hitPoints'])).toEqual([3, 5])
    game.strike()
    expect(game.ids()).toHaveLength(2)
    game.strike()
    expect(game.ids()).toEqual(['ogre-0-0'])
    game.press('d')
    game.advance(0.6)
    expect(game.at()[0]).toBeGreaterThan(5)
  })

  it('TESS-418: a surviving enemy travels visibly and flashes three times without affecting the player', () => {
    const game = setup({ enemies: [enemy('ogre', 4, 3)], kinds: { ogre: { hitPoints: 5 } } })
    face(game)
    game.strike(2 * FRAME)
    for (let frame = 0; frame <= 6; frame++) {
      const drawn = game.drawn()
      const target = drawn.find(({ name }) => name === 'slime')
      expect(target).toBeDefined()
      expect(!!target?.inverted).toBe(frame < 6 && frame % 2 === 0)
      expect(drawn.find(({ name }) => name === 'player')?.inverted).toBeUndefined()
      expect(game.enemyAt()[0]).toBeCloseTo(4 + Math.min(0.5, 0.1 + frame * 0.25))
      game.advance(0.05)
    }
  })

  it('stops enemy recoil at terrain, objects and the map edge', () => {
    for (const options of [{ collision: solid([5, 3]) }, { map: { objects: [makeObject('c', 'crate', 5, 3)] } }, { map: { width: 5 } }]) {
      const game = setup({ ...options, enemies: [enemy('ogre', 4, 3)], kinds: { ogre: { hitPoints: 5 } } })
      face(game)
      game.strike()
      expect(game.enemies()[0]['hitPoints']).toBe(3)
      expect(game.enemyAt()).toEqual([4, 3])
    }
  })

  it('a new strike can hit during recoil', () => {
    const game = setup({ enemies: [enemy('ogre', 4, 3)], kinds: { ogre: { hitPoints: 5 } } })
    face(game)
    game.strike(2 * FRAME)
    expect(game.enemies()[0].isShifted).toBe(true)
    game.engine['cancelAction']()
    game.strike(2 * FRAME)
    expect(game.enemies()[0]['hitPoints']).toBe(1)
  })

  it('reach two enemies in one strike', () => {
    const game = setup({ enemies: [enemy('wall', 4, 3), enemy('wall', 5, 3)] })
    face(game)
    game.strike()
    expect(game.ids()).toEqual([])
  })

  it('show "blocked" for an immune enemy, once', () => {
    const game = setup({ enemies: [enemy('ghost', 5, 3)], kinds: { ghost: { immuneTags: ['fire', 'blade'] } } })
    face(game)
    game.strike(2 * FRAME)
    expect(game.outcomes()).toEqual(['blocked'])
    expect(game.enemies()[0].isShifted).toBe(false)
    expect(game.drawn().some(({ inverted }) => inverted)).toBe(false)
    game.advance(0.12)
    expect(game.outcomes()).toHaveLength(1)
    game.advance(0.1)
    expect(game.ids()).toHaveLength(1)
  })

  it.each([
    ['a wall', { collision: solid([4, 3]) }],
    ['a solid object', { map: { objects: [makeObject('c', 'crate', 4, 3)] } }],
  ])('do not reach an enemy behind %s', (_name, options) => {
    const game = setup({ enemies: [enemy('wall', 5, 3)], ...options })
    face(game)
    game.strike()
    expect(game.ids()).toHaveLength(1)
  })
})

describe('defeat', () => {
  const dying = kind({ type: 'stand' }).sprite
  const withDeath = { ...dying, states: [...dying.states, { ...makeState('puff', [{ ...makeFrame(16, 0), duration: 100 }, { ...makeFrame(32, 0), duration: 200 }]), tag: 'die' as const }] }

  it('plays the state "die" once. The enemy neither blocks nor hurts meanwhile', () => {
    const game = setup({ enemies: [enemy('slime', 5, 3)], kinds: { slime: { touchDamage: 1, sprite: withDeath } } })
    game.player.direction = 'right'
    game.strike(2 * FRAME)
    const [slime] = game.enemies()
    expect(slime.isDefeated).toBe(true)
    expect(game.drawn().some(({ name }) => name === 'slime')).toBe(true)
    game.player.setCollisionPosition(4 * TILE, 3 * TILE)
    game.advance(0.24)
    expect([game.health(), game.ids()]).toEqual([6, [slime.id]])
    game.press('d')
    game.advance(0.02)
    expect(game.at()[0]).toBeGreaterThan(4)
    game.advance(0.04)
    expect(game.ids()).toEqual([])
  })

  it('is over after a long frame', () => {
    const game = setup({ enemies: [enemy('slime', 5, 3)], kinds: { slime: { sprite: withDeath } } })
    game.player.direction = 'right'
    game.tap('j')
    for (let frame = 0; frame < 4; frame += 1) game.engine['update'](0.1)
    expect(game.ids()).toEqual([])
  })

  it('comes before a touch in the same tick', () => {
    const game = setup({ enemies: [enemy('slime', 5, 3)] })
    game.player.direction = 'right'
    game.tap('j')
    // The press starts the action at the end of this tick.
    game.player.invincibleTimer = 0.02
    game.advance(0.02)
    game.player.setCollisionPosition(4 * TILE, 3 * TILE)
    game.player.invincibleTimer = 0
    game.advance(0.02)
    expect([game.ids(), game.health()]).toEqual([[], 6])
  })
})

describe('returns', () => {
  const kinds = { slime: { returns: 'on_room_exit' as const }, bat: { returns: 'never' as const }, ghost: { returns: 'on_respawn' as const } }
  const enemies = [enemy('slime', 4, 6), enemy('bat', 5, 6), enemy('ghost', 6, 6)]
  const defeatAll = (game: ReturnType<typeof setup>) => {
    for (const one of [...game.enemies()]) game.engine['hitEnemy']({ sourceId: null, target: one, facing: 'right', contactTag: 'blade', damage: 9, point: { x: 0, y: 0 } })
    game.advance(FRAME)
    expect(game.ids()).toEqual([])
  }
  const die = (game: ReturnType<typeof setup>) => {
    game.engine['hurt'](99)
    expect(game.health()).toBe(6)
  }

  it('after leaving the map', async () => {
    const maps = [groupMap(1, 0, 0, { ...SIZE, enemies }), groupMap(2, 1, 0, { ...SIZE, enemies: [enemy('ghost', 5, 5)] })]
    const game = setup({ enemies: [], maps, kinds, spawn: { x: 9, y: 0 } })
    const walk = async (key: string, mapId: number) => {
      game.press(key)
      for (let tick = 0; tick < 100 && game.mapId() !== mapId; tick += 1) {
        game.advance(FRAME)
        await game.settle()
      }
      game.release(key)
      expect(game.mapId()).toBe(mapId)
    }
    defeatAll(game)
    await walk('d', 2)
    defeatAll(game)
    await walk('a', 1)
    expect(game.ids()).toEqual(['slime-4-6'])
    // The respawn counts for all maps, but the one that never returns stays away.
    die(game)
    expect(game.ids()).toEqual(['slime-4-6', 'ghost-6-6'])
    await walk('d', 2)
    expect(game.ids()).toEqual(['ghost-5-5'])
  })

  it('after a respawn, and living ones have all hit points again', () => {
    const game = setup({ enemies: [...enemies, enemy('ogre', 1, 6)], kinds: { ...kinds, ogre: { hitPoints: 9 } } })
    const [, , , ogre] = game.enemies()
    ogre.takeHit({ contactTag: 'blade', damage: 4 })
    for (const one of game.enemies().slice(0, 3)) game.engine['hitEnemy']({ sourceId: null, target: one, facing: 'right', contactTag: 'blade', damage: 9, point: { x: 0, y: 0 } })
    die(game)
    expect(game.ids()).toEqual(['ghost-6-6', 'ogre-1-6'])
    expect(game.enemies()[1]['hitPoints']).toBe(9)
  })
})

describe('safe places', () => {
  it.each([
    ['at the start', {}, false],
    ['at the respawn', {}, true],
    ['at the spawn point', { map: { spawnPoint: { x: 3, y: 3 } } }, true],
  ])('are not inside or beside of an enemy: %s', (_name, options, isRespawn) => {
    const game = setup({ enemies: [enemy('slime', 3, 3)], ...options })
    if (isRespawn) game.engine['hurt'](99)
    const start = game.at()
    expect(Math.abs(start[0] - 3) >= 2 || Math.abs(start[1] - 3) >= 1).toBe(true)
    game.advance(3)
    expect([game.health(), game.at()]).toEqual([6, start])
  })

  it('keep the spawn point if no enemy is there', () => {
    const game = setup({ enemies: [enemy('slime', 7, 7)], map: { spawnPoint: { x: 1, y: 1 } } })
    game.engine['hurt'](99)
    expect(game.at()).toEqual([1, 1])
  })

  it('do not let the player enter a map inside of an enemy', async () => {
    const maps = [groupMap(1, 0, 0, SIZE), groupMap(2, 1, 0, { ...SIZE, enemies: [enemy('wall', 0, 3)] })]
    const game = setup({ enemies: [], maps, spawn: { x: 9, y: 3 } })
    game.press('d')
    for (let tick = 0; tick < 10; tick += 1) {
      game.advance(FRAME)
      await game.settle()
    }
    expect([game.mapId(), game.engine['activeTransition']]).toEqual([1, null])
  })
})

it('"Show contacts" shows the box of a living enemy', () => {
  const game = setup({ enemies: [enemy('wall', 5, 3)], kinds: { wall: { collisionBox: { offsetX: 1, offsetY: 1, width: 10, height: 6 } } } })
  const ctx = game.engine['ctx'] as unknown as { fillStyle: string; fillRect: (...rect: number[]) => void }
  const rects = () => {
    const found: number[][] = []
    const spy = vi.spyOn(ctx, 'fillRect').mockImplementation((...rect) => { if (ctx.fillStyle === OVERLAY_COLORS.enemy) found.push(rect) })
    game.engine['render']()
    spy.mockRestore()
    return found
  }
  expect(rects()).toEqual([])
  game.engine.showContacts(true)
  expect(rects()).toEqual([[80, 48, 10, 1], [80, 53, 10, 1], [80, 48, 1, 6], [89, 48, 1, 6]])
  game.player.direction = 'right'
  game.strike(0.04)
  expect(rects()).toEqual([])
})
