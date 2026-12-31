// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { Equipment } from '../../../model/equipment'
import type { Facing, SpriteAction } from '../../../model/spriteActions'
import type { AttackAction, EnemyAttack, EnemySenses, GameMap, PlacedEnemy, PlayerConfig, TileCell } from '../../../model/types'
import { OVERLAY_COLORS } from '../CombatOverlay'
import type { EnemyKind } from '../EnemyEntity'
import { createEngine, groupMap, TILE } from './harness/createEngine'
import { enemy, kind, sprite } from './harness/enemies'

const SIZE = { width: 10, height: 8 }
const SENSES: EnemySenses = { range: 4, giveUpRange: 6, needsClearView: false, reaction: 'turn', followSpeed: 3 }
const step = (id: string) => ({ id, duration: 200, body: null, held: null })
const steps = (facing: string) => ({ steps: [step(`${facing}1`), step(`${facing}2`)] })
/** A windup of 0.2 s and a strike of 0.2 s. The left side is mirrored. */
const BITE: SpriteAction = { id: 'bite', name: 'Bite', sequences: { right: steps('r'), left: { mirrorOf: 'right' }, down: steps('d'), up: steps('u') } }
/** One cell in front of the enemy, only in the second step. */
const contactAreas = {
  r2: { x: 16, y: 4, width: 16, height: 8 }, d2: { x: 4, y: 16, width: 8, height: 16 }, u2: { x: 4, y: -16, width: 8, height: 16 },
}
const strike = (damage = 2): AttackAction => ({ type: 'action', spriteActionId: 'bite', damage, contactAreas })
const attackOf = (changes: Partial<EnemyAttack> = {}): EnemyAttack => ({ id: 'a', name: 'Bite', range: 1, cooldown: 60_000, sequence: [strike()], ...changes })

const swing: SpriteAction = { id: 'swing', name: 'Swing', sequences: { right: { steps: [{ ...step('s1'), duration: 20 }] } } }
const EQUIPMENT: Equipment = {
  revision: 1, items: [{ id: 'sword', name: 'Sword', icon: null, actionSetId: 'slash' }],
  actionSets: [{ id: 'slash', name: 'Slash', behavior: { type: 'directional_contact', contactTag: 'blade', damage: 1, contactAreas: { s1: { x: 16, y: 0, width: 16, height: 16 } } } }],
}
const LOADOUT = { actionBindings: [{ actionSetId: 'slash', spriteActionId: 'swing' }], ownedItemIds: ['sword'], startingSlots: ['sword', null] as [string, null] }
const crate = makeObjectType('crate', 'crate', 0)
const TYPES = [{ ...crate, config: { ...crate.config, defaultSolid: true, contactReactions: { destructible: true, hitPoints: 1, defeatStateId: null, responses: [{ contactTag: 'enemy', type: 'damage' as const }] } } }]

type Options = {
  placed?: PlacedEnemy[]
  attacks?: EnemyAttack[]
  changes?: Partial<EnemyKind>
  collision?: TileCell[]
  map?: Partial<GameMap>
  maps?: GameMap[]
  spawn?: { x: number; y: number }
  player?: Partial<PlayerConfig>
}

/** An enemy at 3,3 that looks away from the player in the next cell. */
function setup({ placed = [enemy('bat', 3, 3, 'left')], attacks = [attackOf()], changes = {}, collision = [], map, maps = [], spawn = { x: 4, y: 3 }, player }: Options = {}) {
  const game = createEngine({
    map: maps[0] ?? makeMap(1, 'Test', { ...SIZE, enemies: placed, ...map }, { collision }), maps, spawn, objectTypes: TYPES,
    equipment: EQUIPMENT, actions: [swing], player: { loadout: LOADOUT, ...player },
    enemyKinds: new Map([['bat', kind({ type: 'stand' }, { sprite: { ...sprite, actions: [BITE] }, senses: SENSES, attacks, hitPoints: 5, ...changes })]]),
  })
  const bat = () => game.engine['enemies'][0]
  return {
    ...game, bat,
    health: () => game.state.health.currentHalfHearts,
    pose: () => bat().actionStep?.id ?? null,
    putPlayer: (x: number, y: number) => game.player.setPosition(x * TILE, y * TILE),
    playerAt: () => [game.player.collisionX, game.player.collisionY].map((pixels) => Number((pixels / TILE).toFixed(6))),
  }
}

it('shows a windup, strikes once and shifts the player away', () => {
  const game = setup()
  game.advance(0.02)
  expect([game.pose(), game.bat().direction]).toEqual(['r1', 'right'])
  game.advance(0.18)
  expect(game.health()).toBe(6)
  game.advance(0.04)
  expect([game.pose(), game.health(), game.player.isShifted]).toEqual(['r2', 4, true])
  game.advance(0.02)
  expect(game.playerAt()[0]).toBeGreaterThan(4)
  expect(game.playerAt()[0]).toBeLessThan(4.5)
  expect(game.drawn().some(({ name }) => name === 'player')).toBe(true)
  game.advance(1.48)
  expect([game.pose(), game.health(), game.playerAt()]).toEqual([null, 4, [4.5, 3]])
})

it('does no damage if the player steps away during the windup', () => {
  const game = setup()
  game.advance(0.1)
  game.putPlayer(4, 5)
  game.advance(1)
  expect(game.health()).toBe(6)
})

it.each<[Facing, number, number]>([['right', 1, 0], ['left', -1, 0], ['down', 0, 1], ['up', 0, -1]])('strikes to all sides, wherever it looked before: %s', (facing, dx, dy) => {
  for (const before of ['up', 'down', 'left', 'right'] as const) {
    const game = setup({ placed: [enemy('bat', 3, 3, before)], spawn: { x: 3 + dx, y: 3 + dy } })
    game.advance(0.6)
    expect([game.bat().direction, game.health()]).toEqual([facing, 4])
    expect(game.playerAt()).toEqual([3 + dx * 1.5, 3 + dy * 1.5])
  }
})

it('keeps the direction during an action, and strikes at the place where the player was', () => {
  const game = setup()
  game.advance(0.1)
  game.putPlayer(3, 4)
  game.advance(0.28)
  expect([game.bat().direction, game.health()]).toEqual(['right', 6])
})

it('needs senses, a player in line and the range', () => {
  const poseAfter = (options: Options) => { const game = setup(options); game.advance(0.1); return game.pose() }
  expect(poseAfter({ changes: { senses: null } })).toBeNull()
  expect(poseAfter({ spawn: { x: 4, y: 4 } })).toBeNull()
  expect(poseAfter({ spawn: { x: 5, y: 3 } })).toBe('r1')
  expect(poseAfter({ spawn: { x: 6, y: 3 } })).toBeNull()
  expect(poseAfter({ attacks: [] })).toBeNull()
})

it('is covered by walls and solid objects, and does not hit objects or other enemies', () => {
  const reach = { r2: { x: 16, y: 4, width: 32, height: 8 } }
  const attacks = [attackOf({ sequence: [{ ...strike(), contactAreas: reach }] })]
  const open = setup({ attacks, spawn: { x: 5, y: 3 } })
  open.advance(0.5)
  expect(open.health()).toBe(4)

  const wall = setup({ attacks, spawn: { x: 5, y: 3 }, collision: [{ x: 4, y: 3, tilesetId: null, tileIndex: 0 }] })
  wall.advance(0.5)
  expect(wall.health()).toBe(6)

  const crates = setup({ attacks, spawn: { x: 5, y: 3 }, map: { objects: [makeObject('c', 'crate', 4, 3)] } })
  crates.advance(0.5)
  expect([crates.health(), crates.find('c')?.id]).toEqual([6, 'c'])

  const between = setup({ attacks, spawn: { x: 5, y: 3 }, placed: [enemy('bat', 3, 3), enemy('bat', 4, 3)], changes: { hitPoints: 1 } })
  between.advance(0.5)
  expect([between.health(), between.engine['enemies'].map(({ isDefeated }) => isDefeated)]).toEqual([4, [false, false]])
})

describe('an invincible player', () => {
  it('uses up the strike', () => {
    const game = setup()
    game.player.invincibleTimer = 0.3
    game.advance(0.6)
    expect(game.health()).toBe(6)
  })

  it('is not hurt by a second strike of the sequence', () => {
    const attacks = [attackOf({ range: 2, sequence: [strike(), strike(1)].map((entry) => ({ ...entry, contactAreas: { r2: { x: 16, y: 0, width: 48, height: 16 } } })) })]
    const healthAfter = (invincibleDuration: number) => { const game = setup({ attacks, player: { invincibleDuration } }); game.advance(1.2); return game.health() }
    expect(healthAfter(1)).toBe(4)
    expect(healthAfter(0.2)).toBe(3)
  })
})

it('stands still during the sequence, and then follows again until the cooldown is over', () => {
  const game = setup({ spawn: { x: 9, y: 7 }, changes: { senses: { ...SENSES, reaction: 'follow' } }, attacks: [attackOf({ cooldown: 500 })] })
  game.putPlayer(6, 3)
  while (game.pose() === null) game.advance(0.02)
  const x = game.bat().collisionX
  game.putPlayer(7, 3)
  game.advance(0.38)
  expect([game.bat().collisionX, game.health()]).toEqual([x, 6])
  game.advance(0.2)
  expect(game.bat().collisionX).toBeGreaterThan(x)
  expect(game.pose()).toBeNull()
  game.advance(0.4)
  expect(game.pose()).toBe('r1')
})

describe('the sequence', () => {
  it('goes on when the enemy is hurt, and ends with its defeat', () => {
    const hitAfter = (hitPoints: number) => {
      const game = setup({ placed: [enemy('bat', 5, 3)], changes: { hitPoints } })
      game.player.direction = 'right'
      game.advance(0.04)
      game.tap('j')
      game.advance(0.06)
      const pose = game.engine['enemies'][0]?.actionStep?.id ?? null
      game.advance(0.4)
      return [pose, game.health()]
    }
    expect(hitAfter(2)).toEqual(['r1', 4])
    expect(hitAfter(1)).toEqual([null, 6])
  })

  it.each([
    ['the menu', (game: ReturnType<typeof setup>) => { game.tap('Backspace') }],
    ['a dialogue', (game: ReturnType<typeof setup>) => { game.engine['dialogue'].open('Hello') }],
  ])('waits for %s', (_name, interrupt) => {
    const game = setup()
    game.advance(0.1)
    interrupt(game)
    game.advance(2)
    expect([game.pose(), game.health()]).toEqual(['r1', 6])
  })

  it('ends when the player dies, and all enemies start again', () => {
    const game = setup({ placed: [enemy('bat', 3, 3), enemy('bat', 3, 5)], attacks: [attackOf({ sequence: [strike(6), strike(6)] })], map: { spawnPoint: { x: 9, y: 0 } } })
    const [old] = game.engine['enemies']
    game.advance(0.24)
    expect([game.health(), game.playerAt()]).toEqual([6, [9, 0]])
    expect([old.actionStep, game.bat() === old, game.pose()]).toEqual([null, false, null])
    game.advance(1)
    expect(game.health()).toBe(6)
  })

  it('does not reach the player again after the respawn in the same tick', () => {
    const game = setup({ placed: [enemy('bat', 3, 3), enemy('bat', 5, 3)], map: { spawnPoint: { x: 4, y: 3 } } })
    game.state.takeDamage(4)
    while (game.health() === 2) game.advance(0.02)
    expect([game.health(), game.pose()]).toEqual([6, null])
  })

  it('ends when the player leaves the map', async () => {
    const maps = [groupMap(1, 0, 0, { ...SIZE, enemies: [enemy('bat', 8, 3)] }), groupMap(2, 1, 0, SIZE)]
    const game = setup({ maps, spawn: { x: 9, y: 3 } })
    game.press('d')
    game.advance(0.04)
    await game.settle()
    game.advance(2)
    expect([game.mapId(), game.health(), game.engine['enemies']]).toEqual([2, 6, []])
  })
})

it('"Show contacts" shows the area of each enemy next to that of the player', () => {
  const game = setup({ placed: [enemy('bat', 3, 3), enemy('bat', 3, 6)], spawn: { x: 9, y: 0 } })
  game.engine.showContacts(true)
  const areas = () => {
    const tops = new Set<number>()
    const ctx = game.engine['ctx'] as unknown as { fillStyle: string; fillRect: (...rect: number[]) => void }
    const spy = vi.spyOn(ctx, 'fillRect').mockImplementation((_x, y) => { if (ctx.fillStyle === OVERLAY_COLORS.reachable) tops.add(y) })
    game.engine['render']()
    spy.mockRestore()
    return [...tops].sort((a, b) => a - b)
  }
  game.putPlayer(5, 3)
  game.advance(0.3)
  expect(areas()).toEqual([52])
  game.putPlayer(5, 6)
  game.advance(0.3)
  expect(areas()).toEqual([52, 100])
  game.player.direction = 'right'
  game.tap('j')
  game.advance(0.04)
  expect(areas()).toEqual([52, 96, 100])
})
