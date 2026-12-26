// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makeMap, makeObject, makeObjectType, PROPS_ID } from '../../../__tests__/harness/fixtures'
import type { GameMap, MapObject, MovementPattern, ObjectInstanceProperties, ObjectType, PlayerConfig, TileHitbox } from '../../../model/types'
import type { Direction } from '../PlayerEntity'
import { createEngine } from './harness/createEngine'

const KEYS: Record<Direction, string> = { up: 'w', down: 's', left: 'a', right: 'd' }
const DELTA: Record<Direction, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
const DIRECTIONS = Object.keys(KEYS) as Direction[]
const PATTERNS = ['push_once', 'push_infinite'] as const
const FULL_TILE: TileHitbox = { offsetX: 0, offsetY: 0, width: 16, height: 16 }

const solid = (id: string): ObjectType => {
  const type = makeObjectType(id, id, 0)
  return { ...type, config: { ...type.config, defaultSolid: true } }
}
const TYPES: ObjectType[] = [solid('crate'), makeObjectType('coin', 'coin', 1), { ...makeObjectType('spikes', 'spikes', 1), category: 'hazard' }]

const object = (id: string, type: string, x: number, y: number, properties: Partial<ObjectInstanceProperties> = {}): MapObject => {
  const base = makeObject(id, type, x, y)
  return { ...base, properties: { ...base.properties, ...properties } }
}
const crate = (x: number, y: number, pattern: MovementPattern) => object('crate', 'crate', x, y, { movement: { pattern } })

type Options = {
  objects: MapObject[]
  map?: Partial<GameMap>
  walls?: Array<[number, number]>
  spawn?: { x: number; y: number }
  box?: PlayerConfig['collisionBox']
}

/** A map with 9x9 tiles. The player starts in the middle. */
function setup({ objects, map = {}, walls = [], spawn = { x: 4, y: 4 }, box = { width: 16, height: 16, offsetX: 0, offsetY: 0 } }: Options) {
  const { tileWidth = 16, tileHeight = 16 } = map
  const game = createEngine({
    map: makeMap(1, 'Test', { width: 9, height: 9, ...map, objects }, { background: walls.map(([x, y]) => ({ x, y, tilesetId: 1, tileIndex: 5 })) }),
    objectTypes: TYPES, images: { [`${PROPS_ID}:0`]: 'crate' }, hitboxes: new Map([['1:5', FULL_TILE]]), spawn, player: { collisionBox: box },
  })
  const { player, engine } = game
  return {
    ...game,
    isSliding: () => engine['activeSlide'] !== null,
    cell: () => [game.find('crate').x, game.find('crate').y],
    /** Pixels between the collision box and the block on the canvas, in the direction of the push. */
    visibleGap: (direction: Direction) => {
      const drawn = game.drawn()
      const block = drawn.find(({ name }) => name === 'crate')!
      const sprite = drawn.find(({ name }) => name === 'player')!
      const [x, y] = [sprite.x + box.offsetX, sprite.y + box.offsetY]
      return {
        right: block.x - (x + box.width), left: x - (block.x + tileWidth),
        down: block.y - (y + box.height), up: y - (block.y + tileHeight),
      }[direction]
    },
    /** Walks until the push starts. The key stays pressed. */
    startPush: (direction: Direction) => {
      game.press(KEYS[direction])
      for (let tick = 0; tick < 100 && !engine['activeSlide']; tick += 1) game.advance(0.017)
      expect(engine['activeSlide']).not.toBeNull()
    },
    /** Goes on until the slide is over. */
    finish: (onTick = () => {}) => {
      for (let tick = 0; tick < 500 && engine['activeSlide']; tick += 1) {
        onTick()
        game.advance(0.017)
      }
    },
    position: () => [player.collisionX, player.collisionY],
  }
}

describe.each(PATTERNS)('TESS-399: a block with "%s"', (pattern) => {
  describe.each(DIRECTIONS)('pushed %s', (direction) => {
    const [dx, dy] = DELTA[direction]
    const cells = pattern === 'push_once' ? 1 : 2

    it.each<[string, Omit<Options, 'objects'>]>([
      ['square tiles', {}],
      ['tiles that are not square', { map: { tileWidth: 16, tileHeight: 24 } }],
      ['a small collision box with an offset', { box: { width: 9, height: 7, offsetX: 3, offsetY: 8 } }],
    ])('touches the player in every frame: %s', (_case, options) => {
      const { tileWidth = 16, tileHeight = 16 } = options.map ?? {}
      const { width, height } = options.box ?? { width: 16, height: 16 }
      const game = setup({ ...options, objects: [crate(4 + 2 * dx, 4 + 2 * dy, pattern)] })
      const [startX, startY] = game.position()
      game.startPush(direction)
      game.release(KEYS[direction])
      const gaps = new Set<number>()
      game.finish(() => gaps.add(game.visibleGap(direction)))
      expect([...gaps]).toEqual([0])

      // Directly behind the block, with the same position across the push.
      const [x, y] = [4 + (2 + cells) * dx, 4 + (2 + cells) * dy]
      expect(game.cell()).toEqual([x, y])
      expect(game.visibleGap(direction)).toBe(0)
      expect(game.position()).toEqual({
        right: [x * tileWidth - width, startY], left: [(x + 1) * tileWidth, startY],
        down: [startX, y * tileHeight - height], up: [startX, (y + 1) * tileHeight],
      }[direction])
    })
  })

  it('can be pushed again at once in another direction', () => {
    const game = setup({ objects: [crate(5, 4, pattern)] })
    game.startPush('right')
    game.finish()
    game.release('d')
    const [x, y] = game.position()
    game.press('a')
    game.advance(0.1)
    expect(game.position()[0]).toBeLessThan(x)
    expect(game.position()[1]).toBe(y)
  })
})

describe('TESS-399: a wall that stops the player', () => {
  /** The player stands half beside the block, so the lower half of the box is in the next row. */
  const beside = (pattern: MovementPattern, wallX: number) => {
    const game = setup({ objects: [crate(3, 4, pattern)], walls: [[wallX, 5]], spawn: { x: 1, y: 4 } })
    game.player.setCollisionPosition(16, 4 * 16 + 8)
    return game
  }

  it('stops the block after as many cells as the player can follow', () => {
    const game = beside('push_infinite', 5)
    game.startPush('right')
    game.finish()
    expect([game.cell(), game.position()]).toEqual([[5, 4], [64, 72]])
  })

  it.each(PATTERNS)('keeps the block in place when the player cannot follow for one cell: %s', (pattern) => {
    const game = beside(pattern, 3)
    game.press('d')
    game.advance(1)
    expect([game.isSliding(), game.cell()]).toEqual([false, [3, 4]])
    // As in front of every obstacle, up to 1 px too far.
    expect(game.position()[0]).toBeLessThan(33)
  })

  it('counts solid objects too', () => {
    const game = setup({ objects: [crate(3, 4, 'push_infinite'), object('stone', 'crate', 5, 5)], spawn: { x: 1, y: 4 } })
    game.player.setCollisionPosition(16, 72)
    game.startPush('right')
    game.finish()
    expect(game.cell()).toEqual([5, 4])
  })
})

describe('TESS-399: on the way', () => {
  const coin = () => object('coin', 'coin', 4, 5, { interaction: { type: 'collect', lootType: 'rupee', lootAmount: 5 } })
  /** The player reaches the lower row, but the block does not. */
  const push = (item: MapObject, dt: number) => {
    const game = setup({ objects: [crate(2, 4, 'push_infinite'), item], spawn: { x: 1, y: 4 } })
    game.player.setCollisionPosition(16, 72)
    game.startPush('right')
    while (game.isSliding()) game.engine['update'](dt)
    return game
  }

  it.each([0.017, 0.1])('the player collects what the box touches, in ticks of %d s', (dt) => {
    expect(push(coin(), dt).state.inventory.rupees).toBe(5)
  })

  it.each([0.017, 0.1])('a hazard hurts the player once, in ticks of %d s', (dt) => {
    const game = setup({ objects: [crate(2, 4, 'push_infinite'), object('spikes', 'spikes', 4, 4)], spawn: { x: 1, y: 4 } })
    const health = game.state.health.currentHalfHearts
    game.startPush('right')
    while (game.isSliding()) game.engine['update'](dt)
    expect(game.state.health.currentHalfHearts).toBe(health - 1)
    expect([game.cell(), game.position()]).toEqual([[8, 4], [7 * 16, 64]])
  })

  it('a player who dies no longer follows, and the block goes on to its target', () => {
    const game = setup({ objects: [crate(2, 4, 'push_infinite'), object('spikes', 'spikes', 4, 4)], spawn: { x: 1, y: 4 } })
    game.state.takeDamage(game.state.health.currentHalfHearts - 1)
    game.startPush('right')
    game.release('d')
    game.finish()
    expect([game.cell(), game.position()]).toEqual([[8, 4], [16, 64]])
  })

  it('the player stops before something that becomes solid, and the block goes on', () => {
    const game = setup({ objects: [crate(2, 4, 'push_infinite'), object('door', 'crate', 6, 4, { visible: false })], spawn: { x: 1, y: 4 } })
    game.startPush('right')
    while (game.position()[0] < 32) game.advance(0.017)
    game.find('door').properties.visible = true
    game.finish()
    expect(game.cell()).toEqual([8, 4])
    expect(game.position()).toEqual([5 * 16, 64])
  })
})

it('TESS-399: the camera follows the player during the push', () => {
  const game = setup({ map: { width: 30 }, objects: [crate(8, 4, 'push_infinite')], spawn: { x: 7, y: 4 } })
  game.startPush('right')
  const seen: number[] = []
  game.finish(() => seen.push(game.engine['camera'].x))
  expect(seen.at(-1)).toBeGreaterThan(seen[0] + 100)
  expect(game.engine['camera'].x).toBe(30 * 16 - 160)
})
