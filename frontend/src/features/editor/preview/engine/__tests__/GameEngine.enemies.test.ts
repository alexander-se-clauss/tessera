// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import { makeFrame, makeState } from '../../../__tests__/harness/spriteDialog'
import type { Equipment } from '../../../model/equipment'
import type { SpriteDefinition } from '../../../model/sprite'
import type { EnemyMovement, GameMap, MapObject, PlacedEnemy, TileCell } from '../../../model/types'
import type { EnemyKind } from '../EnemyEntity'
import { createEngine, groupMap, TILE } from './harness/createEngine'

const sprite: SpriteDefinition = {
  id: '5', projectId: '1', name: 'Slime', imageUrl: '', blockedColors: [], actions: [], baseFrameWidth: TILE, baseFrameHeight: TILE,
  columns: 1, rows: 1, createdAt: '', updatedAt: '', states: [makeState('walk_down', [makeFrame(0, 0)])],
}
const kind = (movement: EnemyMovement, changes: Partial<EnemyKind> = {}): EnemyKind => ({
  sprite, image: { name: 'slime' } as unknown as HTMLCanvasElement, collisionBox: { offsetX: 0, offsetY: 0, width: TILE, height: TILE }, moveSpeed: 2, movement, ...changes,
})
const PATROL: EnemyMovement = { type: 'patrol', axis: 'horizontal', distance: 3 }
const KINDS = new Map([
  ['guard', kind({ type: 'stand' })],
  ['patrol', kind(PATROL)],
  ['wander', kind({ type: 'wander', radius: 3 })],
])
const enemy = (enemyTypeId: string, x: number, y: number, facing: PlacedEnemy['facing'] = 'right'): PlacedEnemy => ({ id: `${enemyTypeId}-${x}-${y}`, enemyTypeId, x, y, facing })
const solid = (...cells: Array<[number, number]>): TileCell[] => cells.map(([x, y]) => ({ x, y, tilesetId: null, tileIndex: 0 }))
/** An actor can stop less than one pixel inside of an obstacle, as the player does. */
const PIXEL = 1 / TILE
const SIZE = { width: 10, height: 8 }

function start(options: Parameters<typeof createEngine>[0]) {
  const game = createEngine({ enemyKinds: KINDS, ...options })
  const { engine } = game
  /** The upper left corners of the collision boxes, in tiles. */
  const places = () => engine['enemies'].map(({ collisionX, collisionY }) => [collisionX / TILE, collisionY / TILE])
  return { ...game, places }
}

describe('on the map', () => {
  it('three enemies with different movement stay on the map and out of walls', () => {
    const walls: Array<[number, number]> = [[5, 0], [5, 1], [2, 4], [7, 6]]
    const { places, advance } = start({
      map: makeMap(1, 'Test', { ...SIZE, enemies: [enemy('guard', 0, 7, 'up'), enemy('patrol', 3, 1), enemy('wander', 1, 5)] }, { collision: solid(...walls) }),
      spawn: { x: 9, y: 7 },
    })
    const visited = [new Set<string>(), new Set<string>(), new Set<string>()]
    for (let time = 0; time < 60; time += 0.1) {
      advance(0.1)
      places().forEach(([x, y], index) => {
        visited[index].add(`${x},${y}`)
        expect(x).toBeGreaterThanOrEqual(0)
        expect(y).toBeGreaterThanOrEqual(0)
        expect(x).toBeLessThanOrEqual(SIZE.width - 1)
        expect(y).toBeLessThanOrEqual(SIZE.height - 1)
        for (const [wallX, wallY] of walls) expect(Math.abs(x - wallX) <= 1 - PIXEL && Math.abs(y - wallY) <= 1 - PIXEL).toBe(false)
      })
    }
    expect(visited[0]).toEqual(new Set(['0,7']))
    expect(visited[1].size).toBeGreaterThan(5)
    expect(visited[2].size).toBeGreaterThan(5)
  })

  it('turn around at the border of the map and at a solid object', () => {
    const crate = makeObjectType('crate', 'crate', 0)
    const { places, advance } = start({
      map: makeMap(1, 'Test', { ...SIZE, enemies: [enemy('patrol', 8, 1), enemy('patrol', 0, 3)], objects: [makeObject('c', 'crate', 2, 3)] }),
      objectTypes: [{ ...crate, config: { ...crate.config, defaultSolid: true } }], spawn: { x: 9, y: 7 },
    })
    const reached = [0, 0]
    for (let time = 0; time < 5; time += 0.02) {
      advance(0.02)
      places().forEach(([x], index) => { reached[index] = Math.max(reached[index], x) })
    }
    expect(reached[0]).toBeCloseTo(9)
    expect(reached[1]).toBeGreaterThanOrEqual(1)
    expect(reached[1]).toBeLessThan(1 + PIXEL)
  })

  it('are left out without their type, and the map of the editor does not change', () => {
    const map = makeMap(1, 'Test', { ...SIZE, enemies: [enemy('unknown', 1, 1), enemy('patrol', 3, 1)] })
    const before = structuredClone(map)
    const { places, advance } = start({ map })
    advance(1)
    expect(places()).toHaveLength(1)
    expect(map).toEqual(before)
  })
})

it('draws who stands further down in front, by the collision box', () => {
  const { drawn, player } = start({ map: makeMap(1, 'Test', { ...SIZE, enemies: [enemy('guard', 3, 3)] }, { background: [{ x: 3, y: 3, tilesetId: 1, tileIndex: 0 }], foreground: [{ x: 3, y: 3, tilesetId: 1, tileIndex: 1 }] }), images: { '1:0': 'grass', '1:1': 'leaves' } })
  const names = (y: number) => {
    player.setCollisionPosition(3 * TILE, y)
    return drawn().map(({ name }) => name)
  }
  expect(names(3 * TILE - 1)).toEqual(['grass', 'player', 'slime', 'leaves'])
  expect(names(3 * TILE + 1)).toEqual(['grass', 'slime', 'player', 'leaves'])
  expect(names(3 * TILE)).toEqual(['grass', 'slime', 'player', 'leaves'])
})

describe('enemies stand still', () => {
  const withPatrol = (changes: Partial<GameMap> = {}) => makeMap(1, 'Test', { ...SIZE, enemies: [enemy('patrol', 3, 5)], ...changes })
  const expectStill = ({ places, advance }: Pick<ReturnType<typeof start>, 'places' | 'advance'>, isStill = true) => {
    const before = places()
    advance(0.2)
    if (isStill) expect(places()).toEqual(before)
    else expect(places()).not.toEqual(before)
  }

  it('while the dialogue is open', () => {
    const sign: MapObject = makeObject('sign', 'sign', 1, 0)
    sign.properties = { ...sign.properties, interaction: { type: 'talk' }, solidOverride: true, dialogue: 'Hello' }
    const game = start({ map: withPatrol({ objects: [sign] }), objectTypes: [makeObjectType('sign', 'sign', 0)] })
    game.player.direction = 'right'
    game.tap('k')
    game.advance(0.02)
    expectStill(game)
    game.tap('k')
    game.advance(0.02)
    expectStill(game, false)
  })

  it('while the menu is open', () => {
    const game = start({ map: withPatrol() })
    game.tap('Backspace')
    game.advance(0.02)
    expect(game.engine['menu'].isOpen).toBe(true)
    expectStill(game)
    game.tap('Backspace')
    game.advance(0.4)
    expectStill(game, false)
  })

  it('while the preview is paused', () => {
    const { engine, places } = start({ map: withPatrol() })
    engine.start()
    engine.pause()
    const before = places()
    engine['loop'](performance.now() + 100)
    expect(places()).toEqual(before)
    engine.resume()
    engine['loop'](performance.now() + 100)
    expect(places()).not.toEqual(before)
  })

  it('while the next map is loaded and the screen moves to it', async () => {
    const maps = [groupMap(1, 0, 0, { ...SIZE, enemies: [enemy('patrol', 3, 5)] }), groupMap(2, 1, 0, { ...SIZE, enemies: [enemy('patrol', 5, 5)] })]
    const game = start({ map: maps[0], maps, spawn: { x: 9, y: 0 } })
    game.press('d')
    game.advance(0.02)
    expectStill(game)
    await game.settle()
    expect(game.engine['activeTransition']).not.toBeNull()
    expectStill(game)
  })

  it('but not while the player walks against a border without a neighbor', async () => {
    const game = start({ map: withPatrol(), spawn: { x: 9, y: 0 } })
    game.press('d')
    const before = game.places()
    for (let tick = 0; tick < 25; tick += 1) {
      game.advance(0.02)
      await game.settle()
    }
    expect(game.places()[0][0] - before[0][0]).toBeCloseTo(1)
  })

  it('but not during an action of the player', () => {
    const equipment: Equipment = {
      revision: 1, items: [{ id: 'sword', name: 'Sword', icon: null, actionSetId: 'slash' }],
      actionSets: [{ id: 'slash', name: 'slash', behavior: { type: 'directional_contact', contactTag: 'slash', damage: 1, contactAreas: {} } }],
    }
    const step = { id: 's', duration: 500, body: null, held: null }
    const game = start({
      map: withPatrol(), equipment,
      actions: [{ id: 'swing', name: 'Swing', sequences: { up: { steps: [step] }, down: { steps: [step] }, left: { steps: [step] }, right: { steps: [step] } } }],
      player: { loadout: { actionBindings: [{ actionSetId: 'slash', spriteActionId: 'swing' }], ownedItemIds: ['sword'], startingSlots: ['sword', null] } },
    })
    game.tap('j')
    game.advance(0.02)
    expect(game.engine['actions'].isRunning).toBe(true)
    expectStill(game, false)
    expect(game.engine['actions'].isRunning).toBe(true)
  })
})

describe('changing maps', () => {
  async function cross() {
    const maps = [groupMap(1, 0, 0, { ...SIZE, enemies: [enemy('patrol', 3, 5)] }), groupMap(2, 1, 0, { ...SIZE, enemies: [enemy('guard', 5, 5), enemy('guard', 6, 6)] })]
    const game = start({ map: maps[0], maps, spawn: { x: 9, y: 0 } })
    const walk = async (key: string) => {
      game.press(key)
      while (!game.engine['pendingTransition']) game.advance(0.02)
      await game.settle()
      game.release(key)
    }
    return { ...game, walk }
  }

  it('shows the enemies of both maps during the screen transition', async () => {
    const { walk, drawn, advance, places, mapId } = await cross()
    advance(0.5)
    await walk('d')
    advance(0.16)
    expect(drawn().filter(({ name }) => name === 'slime')).toHaveLength(3)
    advance(0.2)
    expect(mapId()).toBe(2)
    expect(places()).toEqual([[5, 5], [6, 6]])
  })

  it('starts again at the place of the editor when the player comes back', async () => {
    const { walk, advance, places, mapId } = await cross()
    advance(0.5)
    expect(places()).not.toEqual([[3, 5]])
    await walk('d')
    advance(0.34)
    await walk('a')
    expect(mapId()).toBe(2)
    advance(0.3)
    advance(0.02)
    expect(mapId()).toBe(1)
    expect(places()).toEqual([[3, 5]])
  })

  it('starts again when the player respawns', () => {
    const spikes = { ...makeObjectType('spikes', 'spikes', 0), category: 'hazard' as const }
    const { state, advance, places, player } = start({
      map: makeMap(1, 'Test', { ...SIZE, enemies: [enemy('patrol', 3, 5)], objects: [makeObject('a', 'spikes', 6, 3)] }), objectTypes: [spikes],
    })
    advance(0.5)
    expect(places()[0][0]).toBeCloseTo(4)
    state.health.currentHalfHearts = 1
    player.setCollisionPosition(6 * TILE, 3 * TILE)
    advance(0.02)
    expect(state.health.currentHalfHearts).toBe(6)
    expect(places()[0][0]).toBeCloseTo(3, 0)
  })
})

describe('a pushed block', () => {
  const type = makeObjectType('crate', 'crate', 0)
  /** The player pushes a block from 2,3 to the right. */
  function push(placed: PlacedEnemy, pattern: 'push_once' | 'push_infinite' = 'push_once', enemyKinds = KINDS) {
    const block = makeObject('block', 'crate', 2, 3)
    block.properties = { ...block.properties, movement: { pattern } }
    const game = start({
      map: makeMap(1, 'Test', { ...SIZE, objects: [block], enemies: [placed] }),
      objectTypes: [{ ...type, config: { ...type.config, defaultSolid: true } }], spawn: { x: 1, y: 3 }, player: { pushDuration: 0.5 }, enemyKinds,
    })
    game.press('d')
    game.advance(0.04)
    return { ...game, block: () => game.find('block').x, isSliding: () => game.engine['activeSlide'] !== null }
  }

  it('does not slide into a cell that an enemy covers, also in part', () => {
    expect(push(enemy('guard', 3, 3)).isSliding()).toBe(false)
    const withHeight = (height: number) => new Map([['guard', kind({ type: 'stand' }, { collisionBox: { offsetX: 0, offsetY: 0, width: 4, height } })]])
    expect(push(enemy('guard', 3, 2), 'push_once', withHeight(TILE + 1)).isSliding()).toBe(false)
    expect(push(enemy('guard', 3, 2), 'push_once', withHeight(TILE)).isSliding()).toBe(true)
  })

  it('stops in front of an enemy on a long way', () => {
    const game = push(enemy('guard', 6, 3), 'push_infinite')
    game.advance(3)
    expect(game.block()).toBe(5)
  })

  it('keeps enemies out of its way while it slides, but they go on', () => {
    const game = push(enemy('patrol', 5, 3, 'left'))
    expect(game.isSliding()).toBe(true)
    const before = game.places()
    game.advance(0.1)
    expect(game.isSliding()).toBe(true)
    expect(game.places()).not.toEqual(before)
    let nearest = 9
    for (let time = 0; time < 1.5; time += 0.02) {
      game.advance(0.02)
      nearest = Math.min(nearest, game.places()[0][0])
    }
    expect(nearest).toBeGreaterThan(4 - PIXEL)
    expect(game.block()).toBe(3)
  })
})
