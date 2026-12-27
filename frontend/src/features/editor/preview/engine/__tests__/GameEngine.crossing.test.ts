// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { GameMap, MapObject } from '../../../model/types'
import { createEngine, groupMap, TILE } from './harness/createEngine'

const FRAME = 0.02
const SIZE = { width: 6, height: 5 }
const BOX = { offsetX: 2, offsetY: 6, width: 12, height: 10 }
const WIDTH = SIZE.width * TILE
const HEIGHT = SIZE.height * TILE
const TYPES = [
  makeObjectType('item', 'item', 0),
  { ...makeObjectType('spikes', 'spikes', 0), category: 'hazard' as const },
]

/**
 * The player starts 1 px before the border, which is less than a frame. `entry` is the position on the next map,
 * and `origin` the one of that map, at least one viewport (160x128) away.
 */
const SIDES = {
  east: { key: 'd', grid: [2, 1], before: [WIDTH - 13, 33], border: [WIDTH - 12, 33], entry: [0, 33], origin: [160, 0] },
  west: { key: 'a', grid: [0, 1], before: [1, 33], border: [0, 33], entry: [WIDTH - 12, 33], origin: [-160, 0] },
  south: { key: 's', grid: [1, 2], before: [33, HEIGHT - 11], border: [33, HEIGHT - 10], entry: [33, 0], origin: [0, 128] },
  north: { key: 'w', grid: [1, 0], before: [33, 1], border: [33, 0], entry: [33, HEIGHT - 10], origin: [0, -128] },
} as const
type Side = keyof typeof SIDES
const ALL = Object.keys(SIDES) as Side[]

function setup(side: Side, { neighbor = true, map = {}, objects = [] }: { neighbor?: boolean; map?: Partial<GameMap>; objects?: MapObject[] } = {}) {
  const { grid: [col, row], before } = SIDES[side]
  const maps = [groupMap(1, 1, 1, { ...SIZE, objects, ...map }), ...(neighbor ? [groupMap(2, col, row, SIZE)] : [])]
  const game = createEngine({ map: maps[0], maps, player: { collisionBox: BOX }, objectTypes: TYPES })
  game.player.setCollisionPosition(before[0], before[1])
  const respond = game.request.getMockImplementation()!
  const waiting: Array<() => void> = []
  return {
    ...game,
    position: () => [game.player.collisionX, game.player.collisionY],
    transition: () => game.engine['activeTransition'],
    pending: () => game.engine['pendingTransition'],
    urls: () => game.request.mock.calls.map(([url]) => url),
    /** The next requests are answered when `answer` is called. */
    delay: () => {
      game.request.mockImplementation(async (url, init) => {
        await new Promise<void>((resolve) => waiting.push(resolve))
        return respond(url, init)
      })
    },
    answer: async () => {
      // One after the other: neighbors, map and events.
      while (waiting.length > 0) {
        waiting.shift()!()
        await game.settle()
      }
    },
  }
}

describe.each(ALL)('%s', (side) => {
  const { key, before, border, entry, origin } = SIDES[side]

  it('needs the key of the direction at the border', () => {
    const { advance, position, press, release, request } = setup(side)
    advance(FRAME)
    for (const other of ALL.filter((candidate) => candidate !== side)) {
      press(SIDES[other].key)
      advance(FRAME)
      release(SIDES[other].key)
    }
    expect(request).not.toHaveBeenCalled()
    expect(position()).not.toEqual(border)
  })

  it('moves the player from the border to the entry position in 320 ms', async () => {
    const { advance, mapId, position, press, release, settle, transition } = setup(side)
    press(key)
    advance(FRAME)
    expect(position()).toEqual(border)
    await settle()
    release(key)
    expect(transition()).toMatchObject({
      direction: side, progress: 0, duration: 320, playerStartX: border[0], playerStartY: border[1],
      playerEntryX: entry[0], playerEntryY: entry[1], origin: { x: origin[0], y: origin[1] },
    })
    advance(0.16)
    expect(transition()!.progress).toBeCloseTo(0.5)
    expect([mapId(), position()]).toEqual([1, [...border]])
    advance(0.18)
    expect(transition()).toBeNull()
    expect([mapId(), position()]).toEqual([2, [...entry]])
  })

  it('draws the player on a line between both positions', async () => {
    const { advance, drawn, press, release, settle, transition } = setup(side)
    const player = () => drawn().find(({ name }) => name === 'player')!
    press(key)
    advance(FRAME)
    await settle()
    release(key)
    // Small maps do not scroll, so the camera moves by the origin of the new map.
    const expected = (progress: number) => [0, 1].map((axis) => {
      const eased = progress < 0.5 ? 2 * progress * progress : -1 + (4 - 2 * progress) * progress
      const offset = [BOX.offsetX, BOX.offsetY][axis]
      return border[axis] + (origin[axis] + entry[axis] - border[axis]) * eased - offset - origin[axis] * eased
    })
    for (let step = 0; step < 16; step += 1) {
      const [x, y] = expected(transition()!.progress)
      expect(Math.abs(player().x - x)).toBeLessThanOrEqual(0.5)
      expect(Math.abs(player().y - y)).toBeLessThanOrEqual(0.5)
      if (step < 15) advance(FRAME)
    }
  })

  it.each<[string, Parameters<typeof setup>[1], number]>([
    ['without a neighbor', { neighbor: false }, 1],
    ['without a group', { map: { mapGroupId: null } }, 0],
    ['without a grid position', { map: { gridCol: null } }, 0],
  ])('keeps the player on the map %s', async (_name, options, requests) => {
    const { advance, pending, position, press, request, settle, transition } = setup(side, options)
    press(key)
    advance(FRAME)
    expect(pending()).toBe(true)
    await settle()
    expect([pending(), transition(), position()]).toEqual([false, null, [...border]])
    for (let step = 0; step < 5; step += 1) {
      advance(FRAME)
      await settle()
    }
    expect(position()).toEqual(border)
    expect(request).toHaveBeenCalledTimes(requests)
  })

  it('waits for a slow answer without moving, also when the key is released', async () => {
    const { advance, answer, delay, mapId, pending, position, press, release, transition, urls } = setup(side)
    delay()
    press(key)
    advance(FRAME)
    advance(1)
    release(key)
    // A key that would move the player along the border.
    press(before[0] === border[0] ? 'a' : 'w')
    advance(1)
    expect([pending(), transition(), position()]).toEqual([true, null, [...border]])
    expect(urls()).toEqual(['/api/map-groups/1/neighbors?col=1&row=1'])

    await answer()
    expect(transition()).not.toBeNull()
    advance(0.34)
    expect(mapId()).toBe(2)
    expect(urls()).toHaveLength(3)
  })
})

it('uses the horizontal direction in a corner, and east when both keys are pressed', async () => {
  const { advance, player, press, request, settle, transition } = setup('east', { map: { gridCol: 1, gridRow: 1 } })
  player.setCollisionPosition(WIDTH - 12, HEIGHT - 10)
  for (const key of ['s', 'a', 'd']) press(key)
  advance(FRAME)
  await settle()
  expect(request).toHaveBeenCalled()
  expect(transition()?.direction).toBe('east')
})

it('starts at a border that the box crosses, and puts it back inside', () => {
  const { advance, pending, player, position, press } = setup('east')
  player.setCollisionPosition(WIDTH - 5, -3)
  press('d')
  advance(FRAME)
  expect([pending(), position()]).toEqual([true, [WIDTH - 12, 0]])
})

it('still counts contacts in the tick in which the crossing begins, but not while it loads', async () => {
  const interaction = { type: 'collect' as const, lootType: 'rupee' }
  const items = ['a', 'b'].map((id) => ({ ...makeObject(id, 'item', 5, 2), properties: { ...makeObject(id, 'item', 5, 2).properties, interaction } }))
  const { advance, answer, delay, health, press, rupees } = (() => {
    const game = setup('east', { objects: [...items, makeObject('spikes', 'spikes', 5, 2)] })
    return { ...game, rupees: () => game.state.inventory.rupees, health: () => game.state.health.currentHalfHearts }
  })()
  delay()
  press('d')
  advance(FRAME)
  expect([rupees(), health()]).toEqual([1, 5])
  advance(2)
  expect([rupees(), health()]).toEqual([1, 5])
  await answer()
  advance(0.34)
  expect([rupees(), health()]).toEqual([1, 5])
})

it('uses the position of the player after loading', async () => {
  const { advance, answer, delay, player, press, transition } = setup('east')
  delay()
  press('d')
  advance(FRAME)
  player.setCollisionPosition(20, 50)
  await answer()
  expect(transition()).toMatchObject({ playerStartX: 20, playerStartY: 50, playerEntryX: 0, playerEntryY: 50 })
})

describe('dying in the tick in which the crossing begins', () => {
  const lethal = { ...makeObject('spikes', 'spikes', 5, 2), properties: { ...makeObject('spikes', 'spikes', 5, 2).properties, damageHalfHearts: 6 } }

  it('keeps the player at the respawn position when the next map is loaded', async () => {
    const { advance, answer, delay, mapId, pending, position, press, release, state, transition } = setup('east', { objects: [lethal] })
    delay()
    press('d')
    advance(FRAME)
    release('d')
    expect([pending(), position(), state.health.currentHalfHearts]).toEqual([false, [0, 0], 6])

    await answer()
    advance(1)
    expect([transition(), mapId(), position()]).toEqual([null, 1, [0, 0]])
  })

  it('does not disturb the next crossing', async () => {
    const { advance, answer, delay, mapId, pending, player, press, release, transition } = setup('east', { objects: [lethal] })
    delay()
    press('d')
    advance(FRAME)
    release('d')
    player.setCollisionPosition(WIDTH - 13, 1)
    // The game-over choice clears held input. Start a new crossing after Respawn.
    press('d')
    advance(FRAME)
    release('d')
    expect(pending()).toBe(true)

    await answer()
    expect(transition()).toMatchObject({ playerEntryX: 0, playerEntryY: 1 })
    advance(0.34)
    expect(mapId()).toBe(2)
  })
})
