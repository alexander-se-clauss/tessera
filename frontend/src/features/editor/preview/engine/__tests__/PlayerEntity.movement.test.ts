import { describe, expect, it } from 'vitest'
import { makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { TileHitbox } from '../../../model/types'
import type { Direction } from '../PlayerEntity'
import { createEngine, TILE } from './harness/createEngine'

const KEYS: Record<Direction, string> = { up: 'w', down: 's', left: 'a', right: 'd' }
const DIRECTIONS = Object.keys(KEYS) as Direction[]
const FULL_TILE: TileHitbox = { offsetX: 0, offsetY: 0, width: TILE, height: TILE }
const SMALL_HITBOX: TileHitbox = { offsetX: 6, offsetY: 6, width: 4, height: 4 }

type Box = { width: number; height: number }

/** A map with 15x15 tiles and solid tiles. The top left corner of the collision box starts at the given pixel. */
function setup({ box, at, solid, hitbox = FULL_TILE }: { box: Box; at: [number, number]; solid: Array<[number, number]>; hitbox?: TileHitbox }) {
  const map = makeMap(1, 'Test', { width: 15, height: 15 }, { background: solid.map(([x, y]) => ({ x, y, tilesetId: 1, tileIndex: 0 })) })
  const { player, press, release, advance } = createEngine({
    map, hitboxes: new Map([['1:0', hitbox]]), player: { collisionBox: { ...box, offsetX: 2, offsetY: 6 } },
  })
  player.setPosition(...at)
  return {
    walk: (direction: Direction, seconds: number) => {
      press(KEYS[direction])
      advance(seconds)
      release(KEYS[direction])
      return [player.collisionX, player.collisionY]
    },
  }
}

/** Free pixels between the box and the hitbox in tile (7, 7) after walking towards it. */
function gapAfterWalking(direction: Direction, box: Box, hitbox: TileHitbox) {
  const centered = (size: number) => 7 * TILE + (TILE - size) / 2
  const away = 60
  const start: Record<Direction, [number, number]> = {
    right: [centered(box.width) - away, centered(box.height)],
    left: [centered(box.width) + away, centered(box.height)],
    down: [centered(box.width), centered(box.height) - away],
    up: [centered(box.width), centered(box.height) + away],
  }
  const [x, y] = setup({ box, at: start[direction], solid: [[7, 7]], hitbox }).walk(direction, 2)
  const left = 7 * TILE + hitbox.offsetX
  const top = 7 * TILE + hitbox.offsetY
  return { right: left - (x + box.width), left: x - (left + hitbox.width), down: top - (y + box.height), up: y - (top + hitbox.height) }[direction]
}

describe.each(DIRECTIONS)('walking %s', (direction) => {
  it.each([
    ['a box larger than the tile', { width: 40, height: 40 }, FULL_TILE],
    ['a hitbox smaller than the box', { width: 12, height: 10 }, SMALL_HITBOX],
    ['a full tile', { width: 12, height: 10 }, FULL_TILE],
  ])('stops at %s', (_name, box, hitbox) => {
    const gap = gapAfterWalking(direction, box, hitbox)
    expect(gap).toBeGreaterThan(-1)
    expect(gap).toBeLessThan(2)
  })
})

it('walks along a wall', () => {
  const wall = Array.from({ length: 15 }, (_, x): [number, number] => [x, 5])
  const { walk } = setup({ box: { width: 12, height: 10 }, at: [20, 5 * TILE - 10], solid: wall })
  const [x, y] = walk('right', 1)
  expect(x).toBeCloseTo(20 + 4 * TILE)
  expect(y).toBe(5 * TILE - 10)
})

it.each([0, 0.5])('walks through a gap of one tile with a box of one tile, %s px off', (offset) => {
  const wall = Array.from({ length: 15 }, (_, x): [number, number] => [x, 5]).filter(([x]) => x !== 7)
  const { walk } = setup({ box: { width: TILE, height: TILE }, at: [7 * TILE + offset, 3 * TILE], solid: wall })
  const [, y] = walk('down', 1)
  expect(y).toBeCloseTo(7 * TILE)
})

describe.each([3.5, 20])('at a speed of %s tiles per second', (moveSpeed) => {
  describe.each([1 / 60, 0.1])('with frames of %s s', (frameSeconds) => {
    it.each(DIRECTIONS.flatMap((direction) => [[direction, 'tile'], [direction, 'object']] as const))('walks %s and stops at a solid %s', (direction, obstacle) => {
      const crate = makeObjectType('crate', 'crate', 0)
      const map = makeMap(1, 'Test', { width: 15, height: 15, objects: obstacle === 'object' ? [makeObject('a', 'crate', 7, 7)] : [] }, {
        collision: obstacle === 'tile' ? [{ x: 7, y: 7, tilesetId: null, tileIndex: 0 }] : [],
      })
      const { engine, player, press } = createEngine({
        map,
        objectTypes: [{ ...crate, config: { ...crate.config, defaultSolid: true } }],
        spawn: { x: 7, y: 7 },
        player: { moveSpeed, collisionBox: { width: TILE, height: TILE, offsetX: 0, offsetY: 0 } },
      })
      const from: Record<Direction, [number, number]> = { right: [2.3, 7], left: [11.7, 7], down: [7, 2.3], up: [7, 11.7] }
      player.setPosition(from[direction][0] * TILE, from[direction][1] * TILE)

      press(KEYS[direction])
      for (let time = 0; time < 3; time += frameSeconds) engine['update'](frameSeconds)

      const before: Record<Direction, [number, number]> = { right: [6, 7], left: [8, 7], down: [7, 6], up: [7, 8] }
      expect(Math.abs(player.collisionX - before[direction][0] * TILE)).toBeLessThan(1)
      expect(Math.abs(player.collisionY - before[direction][1] * TILE)).toBeLessThan(1)
    })
  })
})

describe.each([[16, 16], [32, 16], [16, 32]])('with tiles of %s x %s px', (tileWidth, tileHeight) => {
  it.each([
    ['up', 0, -3.5],
    ['down', 0, 3.5],
    ['left', -3.5, 0],
    ['right', 3.5, 0],
  ] as const)('walks %s at the configured number of tiles per second', (direction, tilesX, tilesY) => {
    const map = makeMap(1, 'Test', { width: 15, height: 15, tileWidth, tileHeight })
    const { engine, player, press } = createEngine({ map, spawn: { x: 7, y: 7 }, player: { moveSpeed: 3.5 } })
    const start = { x: player.collisionX, y: player.collisionY }
    press(KEYS[direction])
    for (let frame = 0; frame < 60; frame += 1) engine['update'](1 / 60)
    expect((player.collisionX - start.x) / tileWidth).toBeCloseTo(tilesX)
    expect((player.collisionY - start.y) / tileHeight).toBeCloseTo(tilesY)
  })
})

it.each([
  [['up', 'left'], 'left'],
  [['down', 'right'], 'right'],
  [['left', 'right'], 'right'],
  [['up', 'down'], 'down'],
] as Array<[Direction[], Direction]>)('walks in one direction while the keys for %s are held: %s', (held, expected) => {
  const { player, press, advance } = createEngine({ map: makeMap(1, 'Test', { width: 15, height: 15 }), spawn: { x: 7, y: 7 } })
  for (const direction of held) press(KEYS[direction])
  advance(0.5)
  const delta: Record<Direction, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
  expect(player.direction).toBe(expected)
  expect(player.collisionX).toBeCloseTo((7 + delta[expected][0] * 2) * TILE)
  expect(player.collisionY).toBeCloseTo((7 + delta[expected][1] * 2) * TILE)
})
