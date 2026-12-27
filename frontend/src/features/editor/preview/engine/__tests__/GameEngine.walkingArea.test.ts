import { describe, expect, it, vi } from 'vitest'
import { makeEvent, makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { MapEvent, TileCell } from '../../../model/types'
import type { Direction } from '../PlayerEntity'
import { createEngine, groupMap, TILE } from './harness/createEngine'
import { enemy, kind } from './harness/enemies'

const KEYS: Record<Direction, string> = { up: 'w', down: 's', left: 'a', right: 'd' }
const DIRECTIONS = Object.keys(KEYS) as Direction[]
const STEP: Record<Direction, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
const SIZE = { width: 9, height: 9 }
const solid = (...cells: Array<[number, number]>): TileCell[] => cells.map(([x, y]) => ({ x, y, tilesetId: null, tileIndex: 0 }))
const crate = makeObjectType('crate', 'crate', 0)
const TYPES = [
  { ...crate, config: { ...crate.config, defaultSolid: true } }, makeObjectType('plate', 'plate', 0),
  { ...makeObjectType('spikes', 'spikes', 0), category: 'hazard' as const },
]

/** The default player of a sprite with 16x16 px. The walking area is the default: 12x5 px at 2,11. */
const DEFAULT = { player: { collisionBox: { offsetX: 2, offsetY: 6, width: 12, height: 10 }, walkingArea: null }, frame: { width: 16, height: 16 } }
/** The body covers the whole sprite of 16x32 px. */
const TALL = {
  player: { collisionBox: { offsetX: 1, offsetY: 2, width: 14, height: 30 }, walkingArea: { offsetX: 2, offsetY: 24, width: 12, height: 8 } },
  frame: { width: 16, height: 32 },
}
const HEROES = [['16x16', DEFAULT], ['16x32', TALL]] as const

describe.each(HEROES)('TESS-443: a sprite of %s', (_name, hero) => {
  /** Centered on the cell, with the lower edge of the sprite on the lower edge of the cell. */
  const on = (x: number, y: number, tile = { width: TILE, height: TILE }) => [x * tile.width + (tile.width - 16) / 2, (y + 1) * tile.height - hero.frame.height]

  it.each([[16, 16], [32, 24]])('stands in the middle of a tile of %i x %i px after start, respawn, checkpoint and warp', async (tileWidth, tileHeight) => {
    const tile = { width: tileWidth, height: tileHeight }
    const game = createEngine({
      ...hero, map: makeMap(1, 'Test', { ...SIZE, tileWidth, tileHeight }), spawn: { x: 2, y: 3 }, events: [makeEvent(1, 6, 6, { type: 'checkpoint', properties: { activation: 'on_enter' } })],
    })
    const sprite = () => [game.player.pixelX, game.player.pixelY]
    expect(sprite()).toEqual(on(2, 3, tile))
    expect([game.player.tileX, game.player.tileY]).toEqual([2, 3])
    game.player.setPosition(100, 100)
    game.engine['handleGameOver']()
    expect(sprite()).toEqual(on(2, 3, tile))
    await game.engine['warp']({ mapId: 1, x: 6, y: 6 })
    game.advance(0.5)
    expect(sprite()).toEqual(on(6, 6, tile))
    game.player.setPosition(6 * tileWidth + 3, 6 * tileHeight + 1)
    game.advance(0.04)
    game.player.setPosition(0, 0)
    game.engine['handleGameOver']()
    expect(sprite()).toEqual(on(6, 6, tile))
  })

  it.each(DIRECTIONS)('walks %s through a path of one tile', (direction) => {
    const [dx, dy] = STEP[direction]
    // Two rows of walls beside the way through the middle of the map.
    const walls = Array.from({ length: 5 }, (_, index) => index + 2).flatMap((at): Array<[number, number]> => (dx ? [[at, 3], [at, 5]] : [[3, at], [5, at]]))
    const { player, press, advance } = createEngine({ ...hero, map: makeMap(1, 'Test', SIZE, { collision: solid(...walls) }), spawn: { x: 4 - 3 * dx, y: 4 - 3 * dy } })
    press(KEYS[direction])
    advance(1.5)
    expect([player.tileX, player.tileY]).toEqual([4 + 3 * dx, 4 + 3 * dy])
  })

  it.each(DIRECTIONS)('stops with the feet in front of a wall, an object and the border when it walks %s', (direction) => {
    const [dx, dy] = STEP[direction]
    const cell: [number, number] = [4 + 2 * dx, 4 + 2 * dy]
    /** Free pixels between the feet and the front of the cell or the map. */
    const gap = (map: Parameters<typeof makeMap>[2], tiles: Parameters<typeof makeMap>[3], end: number) => {
      const { player, press, release, advance } = createEngine({ ...hero, map: makeMap(1, 'Test', { ...SIZE, ...map }, tiles), objectTypes: TYPES, spawn: { x: 4, y: 4 } })
      press(KEYS[direction])
      advance(2)
      release(KEYS[direction])
      const { x, y, width, height } = player.walkingArea
      const front = { up: y, left: x, down: y + height, right: x + width }[direction]
      return Math.abs(front - (4 + (dx + dy > 0 ? end : 1 - end)) * TILE)
    }
    expect(gap({}, { collision: solid(cell) }, 2)).toBeLessThan(1)
    expect(gap({ objects: [makeObject('c', 'crate', ...cell)] }, {}, 2)).toBeLessThan(1)
    expect(gap({}, {}, 5)).toBeLessThan(1)
  })

  it.each(DIRECTIONS)('sets off an event and a plate once, when the center of the feet comes in from the other side of %s', (direction) => {
    const [dx, dy] = STEP[direction]
    const plate = makeObject('p', 'plate', 4, 4)
    const event: MapEvent = makeEvent(1, 4, 4, { type: 'trigger', properties: { activation: 'on_enter', interaction: { type: 'trigger', triggerId: 'event' } } })
    const game = createEngine({
      ...hero, map: makeMap(1, 'Test', { ...SIZE, objects: [{ ...plate, properties: { ...plate.properties, emitter: { triggerId: 'plate', condition: 'on_touched' } } }] }),
      objectTypes: TYPES, events: [event], spawn: { x: 4 - dx, y: 4 - dy },
    })
    const fire = vi.spyOn(game.engine as unknown as { fireTrigger: (id?: string | null) => void }, 'fireTrigger')
    const sent = () => fire.mock.calls.flatMap(([id]) => id ?? []).sort()
    const { width, height } = game.player.walkingArea
    const edge = [4 * TILE + (dx < 0 ? TILE : dx > 0 ? 0 : TILE / 2), 4 * TILE + (dy < 0 ? TILE : dy > 0 ? 0 : TILE / 2)]
    const center = (past: number) => game.player.setPosition(edge[0] + dx * past - width / 2, edge[1] + dy * past - height / 2)
    center(-0.5)
    game.advance(0.02)
    expect(sent()).toEqual([])
    center(0.5)
    game.advance(0.02)
    expect(sent()).toEqual(['event', 'plate'])
    game.advance(0.5)
    expect(sent()).toHaveLength(2)
  })

  it('does not go back at once after a warp to another warp', async () => {
    const pair = [makeEvent(1, 1, 4, { type: 'warp', properties: { activation: 'on_enter', destination: { mapId: 1, x: 7, y: 4 } } }), makeEvent(2, 7, 4, { type: 'warp', properties: { activation: 'on_enter', destination: { mapId: 1, x: 1, y: 4 } } })]
    const game = createEngine({ ...hero, map: makeMap(1, 'Test', SIZE), events: pair, spawn: { x: 2, y: 4 } })
    const travel = async () => {
      game.advance(0.4)
      await game.settle()
      game.advance(0.6)
    }
    game.press('a')
    game.advance(0.3)
    game.release('a')
    await travel()
    await travel()
    expect(game.player.tileX).toBe(7)
  })

  it('pushes a block with the feet and stays behind it', () => {
    const block = makeObject('c', 'crate', 4, 4)
    const game = createEngine({
      ...hero, map: makeMap(1, 'Test', { ...SIZE, objects: [{ ...block, properties: { ...block.properties, movement: { pattern: 'push_once' } } }] }), objectTypes: TYPES, spawn: { x: 4, y: 5 },
    })
    game.press('w')
    game.advance(0.4)
    game.release('w')
    game.advance(0.5)
    const { y } = game.find('c')
    expect(y).toBeLessThan(4)
    expect(game.player.walkingArea.y).toBeGreaterThanOrEqual((y + 1) * TILE - 1e-6)
    expect(game.player.walkingArea.y).toBeLessThan((y + 1) * TILE + 1)
  })
})

it('TESS-443: respawns in the middle of the nearest safe cell', () => {
  const game = createEngine({ ...DEFAULT, map: makeMap(1, 'Test', { ...SIZE, objects: [makeObject('a', 'spikes', 2, 3)] }, { collision: solid([1, 3], [3, 3], [2, 2]) }), objectTypes: TYPES, spawn: { x: 2, y: 3 } })
  game.engine['handleGameOver']()
  expect([game.player.pixelX, game.player.pixelY]).toEqual([2 * TILE, 4 * TILE])
})

it('TESS-443: enters the next map with the feet at the border', async () => {
  const maps = [groupMap(1, 0, 1, SIZE), groupMap(2, 0, 0, SIZE)]
  const game = createEngine({ ...TALL, map: maps[0], maps, spawn: { x: 4, y: 0 } })
  game.press('w')
  game.advance(0.2)
  await game.settle()
  game.release('w')
  game.advance(0.4)
  expect(game.mapId()).toBe(2)
  expect(game.player.walkingArea).toMatchObject({ x: 4 * TILE + 2, y: SIZE.height * TILE - 8 })
})

describe('TESS-443: enemies and the body', () => {
  const at = (x: number, y: number, changes = {}, collision: Array<[number, number]> = []) => createEngine({
    ...TALL, map: makeMap(1, 'Test', { ...SIZE, enemies: [enemy('slime', x, y)] }, { collision: solid(...collision) }), spawn: { x: 4, y: 4 },
    enemyKinds: new Map([['slime', kind({ type: 'stand' }, changes)]]),
  })

  it('hurt by a touch of the body above the feet', () => {
    // The body reaches from 50 to 80 px, the feet only from 72 px.
    const game = at(5, 3, { touchDamage: 1 })
    game.player.setPosition(4 * TILE + 3, 72)
    game.advance(0.02)
    expect(game.state.health.currentHalfHearts).toBe(5)
  })

  it('do not see the player through the wall that the body overlaps', () => {
    const senses = { range: 6, giveUpRange: 8, needsClearView: true, reaction: 'follow', followSpeed: 2 }
    const notices = (collision: Array<[number, number]>) => {
      const game = at(4, 0, { senses }, collision)
      game.advance(0.5)
      return game.engine['enemies'][0].collisionY > 0
    }
    expect(notices([])).toBe(true)
    expect(notices([[4, 3]])).toBe(false)
  })
})
