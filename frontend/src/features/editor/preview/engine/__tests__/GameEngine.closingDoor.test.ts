// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { ObjectType } from '../../../model/types'
import { createEngine, TILE } from './harness/createEngine'

const DIRECTIONS = [['w', 0, -1], ['s', 0, 1], ['a', -1, 0], ['d', 1, 0]] as const
const BACK = { w: 's', s: 'w', a: 'd', d: 'a' } as const

const base = makeObjectType('door', 'door', 0)
const door = (open: Partial<NonNullable<ObjectType['config']['stateDefs']>[number]>): ObjectType => ({
  ...base,
  config: {
    ...base.config,
    isStateful: true,
    stateDefs: [
      { id: 'open', name: 'Open', sprite: { tileIndex: 0 }, collision: 'passable', ...open },
      { id: 'closed', name: 'Closed', sprite: { tileIndex: 1 }, collision: 'solid' },
    ],
  },
})
const crate: ObjectType = { ...makeObjectType('crate', 'crate', 0), config: { ...base.config, defaultSolid: true } }

/** The player stands in the middle of the cell 3,3 when the door in this cell closes. */
function closeOnPlayer({ type = door({}), crates = [], walls = [] }: { type?: ObjectType; crates?: Array<[number, number]>; walls?: Array<[number, number]> } = {}) {
  const gate = makeObject('door', 'door', 3, 3)
  const map = makeMap(1, 'Test', {
    width: 7, height: 7,
    objects: [
      { ...gate, properties: { ...gate.properties, listener: { triggerId: 'close', targetStateId: 'closed' } } },
      ...crates.map(([x, y], index) => makeObject(`crate-${index}`, 'crate', x, y)),
    ],
  }, { collision: walls.map(([x, y]) => ({ x, y, tilesetId: null, tileIndex: 0 })) })
  const game = createEngine({ map, objectTypes: [type, crate], player: { collisionBox: { offsetX: 0, offsetY: 0, width: 12, height: 12 } } })
  const start = 3 * TILE + 2
  game.player.setCollisionPosition(start, start)
  game.engine['fireTrigger']('close')
  // An object that appears drops in first and is solid afterwards.
  game.advance(0.5)
  expect(game.engine['objectCollision'].isSolid(3, 3)).toBe(true)
  return {
    walk: (key: string, seconds: number) => {
      game.press(key)
      game.advance(seconds)
      game.release(key)
      return [game.player.collisionX, game.player.collisionY]
    },
    start,
  }
}

describe.each([
  ['a passable door', door({})],
  ['an absent door', door({ absent: true })],
])('%s closes on the player', (_name, type) => {
  it.each(DIRECTIONS)('the player can leave with %s, but not come back', (key, dx, dy) => {
    const { walk, start } = closeOnPlayer({ type })
    const outside = walk(key, 0.5)
    expect(outside).toEqual([expect.closeTo(start + dx * 2 * TILE), expect.closeTo(start + dy * 2 * TILE)])

    const [x, y] = walk(BACK[key], 1)
    // Next to the door on the same side, less than 1 px away.
    const gap = Math.max(Math.abs(x - start), Math.abs(y - start)) - 14
    expect(gap).toBeGreaterThan(-1)
    expect(gap).toBeLessThan(2)
  })
})

it('walls and other solid objects still block the player who leaves', () => {
  const { walk } = closeOnPlayer({ crates: [[4, 3], [3, 2]], walls: [[2, 3]] })
  for (const [key, dx, dy] of DIRECTIONS.filter(([name]) => name !== 's')) {
    const [x, y] = walk(key, 1)
    // The box of 12 px stays inside of the cell and stops less than 1 px before its border.
    const inCell = (dx === 0 ? y : x) - 3 * TILE
    expect(Math.abs(inCell - (dx + dy > 0 ? 4 : 0)), key).toBeLessThan(1)
  }
  expect(walk('s', 1)[1]).toBeGreaterThan(4 * TILE)
})
