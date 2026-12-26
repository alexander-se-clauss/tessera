// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import { makeFrame, makeState } from '../../../__tests__/harness/spriteDialog'
import type { EnemyMovement, EnemySenses, GameMap, PlacedEnemy, TileCell } from '../../../model/types'
import { OVERLAY_COLORS } from '../CombatOverlay'
import type { EnemyKind } from '../EnemyEntity'
import { createEngine, groupMap, TILE } from './harness/createEngine'
import { enemy, kind } from './harness/enemies'

const SIZE = { width: 10, height: 8 }
const FOLLOW: EnemySenses = { range: 4, giveUpRange: 6, needsClearView: false, reaction: 'follow', followSpeed: 3 }
const solid = (...cells: Array<[number, number]>): TileCell[] => cells.map(([x, y]) => ({ x, y, tilesetId: null, tileIndex: 0 }))
const crate = makeObjectType('crate', 'crate', 0)
const TYPES = [{ ...crate, config: { ...crate.config, defaultSolid: true } }]

type Options = {
  placed?: PlacedEnemy
  senses?: Partial<EnemySenses> | null
  movement?: EnemyMovement
  changes?: Partial<EnemyKind>
  collision?: TileCell[]
  map?: Partial<GameMap>
  maps?: GameMap[]
  spawn?: { x: number; y: number }
}

function setup({ placed = enemy('bat', 1, 3), senses = {}, movement = { type: 'stand' }, changes = {}, collision = [], map, maps = [], spawn = { x: 9, y: 7 } }: Options = {}) {
  const game = createEngine({
    map: maps[0] ?? makeMap(1, 'Test', { ...SIZE, enemies: [placed], ...map }, { collision }), maps, spawn, objectTypes: TYPES, player: { pushDuration: 0.5 },
    enemyKinds: new Map([['bat', kind(movement, { senses: senses && { ...FOLLOW, ...senses }, ...changes })]]),
  })
  const bat = () => game.engine['enemies'][0]
  return {
    ...game, bat,
    at: () => [bat().collisionX / TILE, bat().collisionY / TILE],
    putPlayer: (x: number, y: number) => game.player.setCollisionPosition(x * TILE, y * TILE),
    playerAt: () => [game.player.collisionX / TILE, game.player.collisionY / TILE],
    hasNoticed: () => bat()['behavior'].hasNoticedPlayer,
  }
}
/** Up to one pixel before the limit. */
const near = (limit: number) => expect.closeTo(limit, 0.9)

it('patrols, notices the player, follows, gives up and goes back to its patrol', () => {
  const game = setup({ movement: { type: 'patrol', axis: 'horizontal', distance: 2 }, senses: { range: 2, giveUpRange: 4 }, spawn: { x: 9, y: 0 } })
  game.advance(0.5)
  expect([game.at()[0] > 1.5, game.hasNoticed()]).toEqual([true, false])
  game.putPlayer(2, 5)
  game.advance(1)
  expect(game.at()[1]).toBeGreaterThan(3.5)
  expect(game.playerAt()).toEqual([2, 5])
  game.putPlayer(9, 0)
  game.advance(2)
  expect(game.hasNoticed()).toBe(false)
  const seen = new Set<number>()
  for (let time = 0; time < 3; time += 0.02) {
    game.advance(0.02)
    expect(game.at()[1]).toBeCloseTo(3)
    seen.add(Math.round(game.at()[0]))
  }
  expect([...seen].sort()).toEqual([1, 2, 3])
})

describe('following', () => {
  it('stops at the player, faces it and never pushes it', () => {
    for (const [x, y, facing] of [[4, 3, 'right'], [1, 6, 'down'], [1, 0, 'up']] as const) {
      const game = setup()
      game.putPlayer(x, y)
      game.advance(3)
      expect(game.playerAt()).toEqual([x, y])
      expect(game.bat().isTouching(game.player)).toBe(true)
      expect(game.bat().direction).toBe(facing)
    }
  })

  it('goes on while the player is shifted and invincible, and hurts again only afterwards', () => {
    const game = setup({ changes: { touchDamage: 1 } })
    game.putPlayer(4, 3)
    while (game.state.health.currentHalfHearts === 6) game.advance(0.02)
    game.advance(0.6)
    expect(game.playerAt()).toEqual([expect.closeTo(4.5), 3])
    expect(game.bat().isTouching(game.player)).toBe(true)
    expect(game.state.health.currentHalfHearts).toBe(5)
    game.advance(0.3)
    expect(game.state.health.currentHalfHearts).toBe(4)
  })

  it('reaches a player in a corner, and stands still there', () => {
    const game = setup({ placed: enemy('bat', 3, 2) })
    game.putPlayer(0, 0)
    game.advance(4)
    expect(game.bat().isTouching(game.player)).toBe(true)
    expect(game.playerAt()).toEqual([0, 0])
    const place = [game.at(), game.bat().direction]
    game.advance(1)
    expect([game.at(), game.bat().direction]).toEqual(place)
  })

  it('goes along a wall without crossing it, and gets stuck in a corner of walls', () => {
    const wall = solid([3, 1], [3, 2], [3, 3], [3, 4], [2, 4], [1, 4], [0, 4])
    const game = setup({ placed: enemy('bat', 1, 1), collision: wall, senses: { range: 8, giveUpRange: 9 } })
    game.putPlayer(5, 5)
    for (let time = 0; time < 4; time += 0.02) {
      game.advance(0.02)
      const [x, y] = game.at()
      expect(wall.some((cell) => Math.abs(cell.x - x) <= 1 - 1 / TILE && Math.abs(cell.y - y) <= 1 - 1 / TILE)).toBe(false)
    }
    expect(game.at()).toEqual([near(2), near(3)])
    const { direction } = game.bat()
    game.advance(1)
    expect(game.bat().direction).toBe(direction)
  })
})

describe('clear view', () => {
  const senses = { needsClearView: true }

  it('is blocked by a wall', () => {
    const game = setup({ senses, collision: solid([3, 3]) })
    game.putPlayer(4, 3)
    game.advance(1)
    expect(game.at()).toEqual([1, 3])
    game.putPlayer(4, 1)
    game.advance(0.5)
    expect(game.hasNoticed()).toBe(true)
  })

  it('opens with a door', () => {
    const door = makeObject('door', 'crate', 3, 3)
    const game = setup({ senses, map: { objects: [door] } })
    game.putPlayer(4, 3)
    game.advance(1)
    expect(game.hasNoticed()).toBe(false)
    game.find('door').properties.solidOverride = false
    game.engine['rebuildObjectCollisionMap']()
    game.advance(0.5)
    expect(game.hasNoticed()).toBe(true)
  })

  it('ends with a block that is pushed in between', () => {
    const block = makeObject('block', 'crate', 2, 4)
    block.properties = { ...block.properties, movement: { pattern: 'push_once' } }
    const game = setup({ placed: enemy('bat', 3, 1), senses: { ...senses, reaction: 'turn' }, map: { objects: [block] } })
    game.putPlayer(1, 4)
    game.advance(0.1)
    // The block does not hide the player here yet.
    game.putPlayer(3, 6)
    game.advance(1.5)
    expect(game.hasNoticed()).toBe(true)

    game.putPlayer(1, 4)
    game.press('d')
    game.advance(1)
    game.release('d')
    expect([game.find('block').x, game.hasNoticed()]).toEqual([3, true])
    game.putPlayer(3, 6)
    game.advance(0.9)
    expect(game.hasNoticed()).toBe(true)
    game.advance(0.2)
    expect(game.hasNoticed()).toBe(false)
  })
})

describe('the end of a chase', () => {
  it('comes when the player respawns', () => {
    const game = setup({ map: { spawnPoint: { x: 9, y: 7 } } })
    game.putPlayer(4, 3)
    game.advance(0.5)
    expect(game.at()[0]).toBeGreaterThan(2)
    game.engine['hurt'](99)
    game.advance(0.5)
    expect([game.hasNoticed(), game.at()]).toEqual([false, [1, 3]])
  })

  it('comes when the player leaves the map', async () => {
    const maps = [groupMap(1, 0, 0, { ...SIZE, enemies: [enemy('bat', 6, 0)] }), groupMap(2, 1, 0, SIZE)]
    const game = setup({ maps, spawn: { x: 9, y: 0 }, changes: { moveSpeed: 1 }, senses: { followSpeed: 1 } })
    const walk = async (key: string, mapId: number) => {
      game.press(key)
      for (let tick = 0; tick < 100 && game.mapId() !== mapId; tick += 1) {
        game.advance(0.02)
        await game.settle()
      }
      game.release(key)
    }
    game.advance(0.5)
    expect(game.at()[0]).toBeCloseTo(6.5)
    await walk('d', 2)
    expect(game.engine['enemies']).toEqual([])
    await walk('a', 1)
    expect(game.at()).toEqual([6, 0])
  })
})

it('shows the frame of the new direction when it turns while standing', () => {
  const sprite = { ...kind({ type: 'stand' }).sprite, states: ['right', 'left', 'up', 'down'].map((side, index) => makeState(`walk_${side}`, [makeFrame(index * 16, 0)])) }
  const game = setup({ changes: { sprite } })
  const source = () => {
    const spy = vi.fn()
    game.bat().drawAt({ drawImage: spy, imageSmoothingEnabled: false } as unknown as CanvasRenderingContext2D, game.bat().image, 0, 0)
    return spy.mock.calls[0][1]
  }
  game.putPlayer(4, 3)
  game.advance(2)
  expect(source()).toBe(0)
  // On the other side of the enemy, which stands beside the player and does not walk.
  game.putPlayer(game.at()[0] - 1, 3)
  game.advance(0.02)
  expect([game.bat().direction, source()]).toEqual(['left', 16])
})

it('"Show contacts" draws the range that counts at the moment', () => {
  const game = setup({ placed: enemy('bat', 5, 3), senses: { range: 2, giveUpRange: 3, reaction: 'turn' } })
  const ctx = game.engine['ctx'] as unknown as { fillStyle: string; fillRect: (...rect: number[]) => void }
  const width = () => {
    const dots: number[] = []
    const spy = vi.spyOn(ctx, 'fillRect').mockImplementation((x, _y, w, h) => { if (ctx.fillStyle === OVERLAY_COLORS.enemy && w === 1 && h === 1) dots.push(x) })
    game.engine['render']()
    spy.mockRestore()
    return dots.length === 0 ? 0 : Math.max(...dots) - Math.min(...dots)
  }
  game.engine.showContacts(true)
  expect(width()).toBe(4 * TILE)
  game.putPlayer(5, 5)
  game.advance(0.02)
  expect(width()).toBe(6 * TILE)
})
