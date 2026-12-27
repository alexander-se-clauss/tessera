// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { makeEvent, makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import { makeFrame, makeState } from '../../../__tests__/harness/spriteDialog'
import type { Equipment } from '../../../model/equipment'
import type { MapObject, TileCell } from '../../../model/types'
import type { Direction } from '../PlayerEntity'
import { createEngine, groupMap, TILE } from './harness/createEngine'
import { enemy, kind, SWORD } from './harness/enemies'

const KEYS: Record<Direction, string> = { up: 'w', down: 's', left: 'a', right: 'd' }
const DIRECTIONS = Object.keys(KEYS) as Direction[]
const STEP: Record<Direction, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
const SIZE = { width: 9, height: 7 }
/** Each state has its own row on the sheet, so the position in the sprite image shows which frame is drawn. */
const ROWS = ['idle', ...DIRECTIONS.map((side) => `walk_${side}`), ...DIRECTIONS.map((side) => `swim_${side}`), 'drown']
const STATES = ROWS.map((name, row) => makeState(name, [makeFrame(0, row * TILE), makeFrame(TILE, row * TILE)]))
const without = (base: string) => STATES.filter(({ name }) => !name.startsWith(base))
/** Two frames of the harness take 150 ms each. */
const DROWNING = 0.3

const FLIPPERS: Equipment = {
  revision: 1, actionSets: [],
  items: [{ id: 'flippers', name: 'Flippers', icon: null, actionSetId: null, grantsSwimming: true }, { id: 'stone', name: 'Stone', icon: null, actionSetId: null }],
}
const owned = (...ownedItemIds: string[]) => ({ loadout: { actionBindings: [], ownedItemIds, startingSlots: [null, null] as [null, null] } })
const TYPES = [makeObjectType('item', 'item', 0), { ...makeObjectType('spikes', 'spikes', 0), category: 'hazard' as const }]
const flippersAt = (x: number, y: number): MapObject => {
  const object = makeObject('flippers', 'item', x, y)
  return { ...object, properties: { ...object.properties, interaction: { type: 'collect', lootType: 'equipment', itemId: 'flippers' } } } as MapObject
}

/** Water in all cells that the condition names. */
const waterWhere = (isWater: (x: number, y: number) => boolean, { width, height } = SIZE): TileCell[] => (
  Array.from({ length: width * height }, (_, index) => ({ x: index % width, y: Math.floor(index / width), tilesetId: 1, tileIndex: 7 })).filter(({ x, y }) => isWater(x, y))
)
const EAST = waterWhere((x) => x >= 5)

type Options = NonNullable<Parameters<typeof createEngine>[0]>

function setup({ map = {}, water = EAST, ...options }: Omit<Options, 'map' | 'water'> & { map?: Parameters<typeof makeMap>[2]; water?: TileCell[] } = {}) {
  const game = createEngine({ states: STATES, objectTypes: TYPES, spawn: { x: 3, y: 3 }, map: makeMap(1, 'Test', { ...SIZE, ...map }, { background: water }), ...options, water: new Set(['1:7'] as const) })
  return {
    ...game,
    cell: () => [game.player.tileX, game.player.tileY],
    hold: (key: string, seconds: number) => { game.press(key); game.advance(seconds); game.release(key) },
    /** The state and the column of the frame. */
    shown: () => {
      const draw = vi.spyOn(game.engine['ctx'], 'drawImage')
      game.drawn()
      const [, x, y] = draw.mock.calls.find(([image]) => (image as unknown as { name: string }).name === 'player')!
      draw.mockRestore()
      return `${ROWS[y / TILE]} ${x / TILE}`
    },
  }
}

/** From the start at 3,3 until the center of the feet is in the water at x = 5. */
const walkIn = (game: ReturnType<typeof setup>) => {
  game.press('d')
  for (let tick = 0; tick < 60 && !game.player.isDrowning; tick += 1) game.advance(0.02)
  game.release('d')
}

describe('TESS-441: swimming', () => {
  it.each(DIRECTIONS)('shows the swim state while the player crosses water to the %s, and its first frame while it stands', (direction) => {
    const [dx, dy] = STEP[direction]
    const game = setup({ player: { canSwim: true }, spawn: { x: 4 - 2 * dx, y: 3 - 2 * dy }, water: waterWhere((x, y) => Math.abs(x - 4) + Math.abs(y - 3) === 0) })
    game.press(KEYS[direction])
    game.advance(0.24)
    expect(game.shown()).toContain(`walk_${direction}`)
    game.advance(0.24)
    expect(game.cell()).toEqual([4, 3])
    expect(game.shown()).toContain(`swim_${direction}`)
    game.release(KEYS[direction])
    game.advance(0.2)
    expect(game.shown()).toBe(`swim_${direction} 0`)
    game.hold(KEYS[direction], 0.26)
    expect(game.shown()).toContain(`walk_${direction}`)
  })

  it('looks like walking without a swim state for the direction', () => {
    const game = setup({ player: { canSwim: true }, states: without('swim_right') })
    game.hold('d', 0.6)
    expect(game.cell()).toEqual([5, 3])
    expect(game.shown()).toContain('walk_right')
    game.hold('s', 0.1)
    expect(game.shown()).toContain('swim_down')
  })

  it.each([
    ['nothing', {}, false],
    ['the skill of the player', { player: { canSwim: true } }, true],
    ['an owned item without a slot', { equipment: FLIPPERS, player: owned('flippers') }, true],
    ['another item', { equipment: FLIPPERS, player: owned('stone') }, false],
    ['an item that it does not own', { equipment: FLIPPERS, player: owned() }, false],
  ])('needs a skill: with %s', (_name, options, canSwim) => {
    const game = setup(options)
    game.hold('d', 0.7)
    game.advance(DROWNING)
    expect(game.cell()[0] >= 5).toBe(canSwim)
  })

  it.each([[4, 'on the shore'], [5, 'in the first cell of the water']])('works at once after an item at x = %i is collected, %s', (x) => {
    const game = setup({ equipment: FLIPPERS, map: { objects: [flippersAt(x, 3)] } })
    game.hold('d', 0.8)
    expect(game.player.isDrowning).toBe(false)
    expect(game.cell()).toEqual([6, 3])
  })

  it('ends with the item, and the player drowns', () => {
    const game = setup({ equipment: FLIPPERS, player: owned('flippers') })
    game.hold('d', 0.7)
    expect(game.player.isDrowning).toBe(false)
    game.state.inventory.ownedItems.delete('flippers')
    game.advance(0.02)
    expect(game.player.isDrowning).toBe(true)
    game.advance(DROWNING)
    expect(game.cell()).toEqual([4, 3])
  })
})

describe('TESS-441: drowning', () => {
  it('plays the drown state once without input, then the player stands on the shore with the same direction and health', () => {
    const game = setup()
    walkIn(game)
    expect(game.shown()).toBe('drown 0')
    const { x, y } = game.player.walkingArea
    game.press('s')
    game.tap('Backspace')
    game.advance(0.18)
    expect(game.shown()).toBe('drown 1')
    expect(game.player.walkingArea).toMatchObject({ x, y })
    expect(game.engine['menu'].isOpen).toBe(false)
    game.release('s')
    game.advance(0.16)
    expect(game.player.isDrowning).toBe(false)
    expect(game.cell()).toEqual([4, 3])
    // The last position before the water, and not the middle of the cell.
    expect(game.player.walkingArea.x).toBeGreaterThan(x - 2)
    expect(game.player.direction).toBe('right')
    expect(game.shown()).toBe('walk_right 0')
    expect(game.state.health.currentHalfHearts).toBe(6)
    game.hold('a', 0.3)
    expect(game.cell()).toEqual([3, 3])
  })

  it.each([['no drown state', without('drown')], ['one without frames', [...without('drown'), makeState('drown', [])]]])('returns at once with %s', (_name, states) => {
    const game = setup({ states })
    game.hold('d', 1)
    expect(game.player.isDrowning).toBe(false)
    expect(game.cell()).toEqual([4, 3])
    expect(game.state.health.currentHalfHearts).toBe(6)
  })

  it('hurts nobody: enemies and hazards have no effect meanwhile, but the world goes on', () => {
    const slime = kind({ type: 'patrol', axis: 'horizontal', distance: 3 }, { touchDamage: 1 })
    const game = setup({
      map: { objects: [makeObject('spikes', 'spikes', 5, 3)], enemies: [enemy('slime', 7, 3, 'left')] }, enemyKinds: new Map([['slime', slime]]),
    })
    walkIn(game)
    const before = game.engine['enemies'][0].pixelX
    game.advance(DROWNING - 0.04)
    expect(game.player.isDrowning).toBe(true)
    expect(game.engine['enemies'][0].pixelX).toBeLessThan(before)
    expect(game.state.health.currentHalfHearts).toBe(6)
  })

  it('also counts after a shove by an enemy', () => {
    const game = setup({ spawn: { x: 4, y: 3 } })
    game.player.setPosition(4 * TILE + 6, 3 * TILE)
    game.engine['hurt'](1, 'right')
    game.advance(0.3)
    expect(game.player.isDrowning).toBe(true)
    game.advance(DROWNING)
    expect(game.cell()).toEqual([4, 3])
    expect(game.state.health.currentHalfHearts).toBe(5)
  })

  it('ends a running action', () => {
    const equipment = { ...SWORD.equipment, items: [...SWORD.equipment.items, ...FLIPPERS.items] }
    const { loadout } = SWORD.player
    const game = setup({ ...SWORD, equipment, player: { loadout: { ...loadout, ownedItemIds: ['sword', 'flippers'] } } })
    game.hold('d', 0.7)
    game.tap('j')
    game.advance(0.02)
    expect(game.player.actionStep).not.toBeNull()
    game.state.inventory.ownedItems.delete('flippers')
    game.advance(0.02)
    expect(game.player.isDrowning).toBe(true)
    expect(game.player.actionStep).toBeNull()
  })

  it.each([
    ['an enemy', () => ({ enemies: [enemy('slime', 4, 3)] })],
    ['a hazard', () => ({ objects: [makeObject('spikes', 'spikes', 4, 3)] })],
  ])('uses the nearest safe cell if the shore has %s now', (_name, danger) => {
    const game = setup({ enemyKinds: new Map([['slime', kind({ type: 'stand' })]]) })
    walkIn(game)
    const map = game.engine['map']
    Object.assign(map, danger())
    game.engine['setEnemies'](game.engine['createEnemies'](map))
    game.advance(DROWNING + 0.02)
    expect(game.player.isDrowning).toBe(false)
    expect(game.cell()).not.toEqual([4, 3])
    expect(game.cell()[0]).toBeLessThan(5)
  })

  it('does not run an event of the water, and a portal on the shore waits until the player has left it', async () => {
    const message = makeEvent(1, 5, 3, { type: 'message', properties: { activation: 'on_enter', text: 'Splash' } })
    const portal = makeEvent(2, 4, 3, { properties: { activation: 'on_enter', destination: { mapId: 1, x: 1, y: 1 } } })
    const game = setup({ events: [message, portal], spawn: { x: 4, y: 2 }, water: waterWhere((x, y) => x >= 5 || y === 2 && x === 9) })
    game.engine['eventActivations'].arrive(game.engine['events'], { x: 4, y: 3 })
    game.player.setPosition(4 * TILE, 3 * TILE)
    walkIn(game)
    expect(game.engine['dialogue'].isOpen).toBe(false)
    game.advance(DROWNING + 0.1)
    await game.settle()
    game.advance(0.5)
    expect(game.cell()).toEqual([4, 3])
  })

  it('happens only once on a map without a shore', () => {
    const game = setup({ water: waterWhere(() => true) })
    game.advance(0.02)
    expect(game.player.isDrowning).toBe(true)
    game.advance(DROWNING + 0.1)
    expect(game.player.isDrowning).toBe(false)
    game.hold('d', 0.3)
    expect(game.cell()).toEqual([4, 3])
  })

  it('lets go of a pushed block', () => {
    const block = makeObject('block', 'block', 5, 3)
    const type = makeObjectType('block', 'block', 0)
    const game = setup({
      spawn: { x: 4, y: 3 }, player: { pushDuration: 1 }, objectTypes: [{ ...type, config: { ...type.config, defaultSolid: true } }],
      map: { objects: [{ ...block, properties: { ...block.properties, movement: { pattern: 'push_once' } } }] },
    })
    walkIn(game)
    expect(game.player.isDrowning).toBe(true)
    game.advance(1)
    expect(game.cell()).toEqual([4, 3])
    expect(game.find('block').x).toBe(6)
  })
})

describe('TESS-441: arriving in water', () => {
  const IN_WATER = { x: 5, y: 3 }

  it.each([[true, [5, 3]], [false, [4, 3]]])('starts and respawns there only with the skill: %s', (canSwim, cell) => {
    const game = setup({ spawn: IN_WATER, player: { canSwim }, map: { spawnPoint: IN_WATER } })
    expect(game.cell()).toEqual(cell)
    game.player.setPosition(0, 0)
    game.engine['handleGameOver']()
    expect(game.cell()).toEqual(cell)
    game.advance(0.1)
    expect(game.player.isDrowning).toBe(false)
  })

  it.each([[true, [5, 3]], [false, [4, 3]]])('arrives there after a warp only with the skill: %s', async (canSwim, cell) => {
    const game = setup({ spawn: { x: 0, y: 0 }, player: { canSwim } })
    await game.engine['warp']({ mapId: 1, ...IN_WATER })
    game.advance(0.6)
    expect(game.cell()).toEqual(cell)
    expect(game.player.isDrowning).toBe(false)
    if (canSwim) expect(game.shown()).toContain('swim_')
  })

  it.each([[true, 0], [false, 2]])('walks to another map with water at the border, with the skill: %s', async (canSwim, column) => {
    const maps = [groupMap(1, 0, 0, SIZE), groupMap(2, 1, 0, SIZE, { background: waterWhere((x) => x < 2) })]
    const game = createEngine({ map: maps[0], maps, water: new Set(['1:7'] as const), states: STATES, spawn: { x: 8, y: 3 }, player: { canSwim } })
    game.press('d')
    game.advance(0.02)
    await game.settle()
    game.release('d')
    game.advance(1)
    expect(game.mapId()).toBe(2)
    expect([game.player.tileX, game.player.tileY]).toEqual([column, 3])
    expect(game.player.isDrowning).toBe(false)
  })
})
