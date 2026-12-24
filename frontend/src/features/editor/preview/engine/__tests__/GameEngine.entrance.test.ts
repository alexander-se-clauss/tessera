import { describe, expect, it } from 'vitest'
import { makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { GameMap } from '../../../model/types'
import { createEngine, groupMap, TILE } from './harness/createEngine'

const SIZE = { width: 6, height: 6 }
const BOX = { offsetX: 2, offsetY: 6, width: 12, height: 10 }
const crate = makeObjectType('crate', 'crate', 0)
const solidCrate = { ...crate, config: { ...crate.config, defaultSolid: true } }

/** The player walks over the border next to the cell 4 of that side. */
const SIDES = {
  east: { key: 'd', back: 'a', grid: [2, 1], start: { x: 5, y: 4 }, entry: { x: 0, y: 4 } },
  west: { key: 'a', back: 'd', grid: [0, 1], start: { x: 0, y: 4 }, entry: { x: 5, y: 4 } },
  south: { key: 's', back: 'w', grid: [1, 2], start: { x: 4, y: 5 }, entry: { x: 4, y: 0 } },
  north: { key: 'w', back: 's', grid: [1, 0], start: { x: 4, y: 0 }, entry: { x: 4, y: 5 } },
} as const

describe.each(Object.keys(SIDES) as Array<keyof typeof SIDES>)('%s', (side) => {
  const { key, back, grid: [col, row], start, entry } = SIDES[side]

  async function cross(overrides: Partial<GameMap>, solid: Array<{ x: number; y: number }> = []) {
    const target = groupMap(2, col, row, { ...SIZE, ...overrides }, { collision: solid.map((cell) => ({ ...cell, tilesetId: null, tileIndex: 0 })) })
    const maps = [groupMap(1, 1, 1, SIZE), target]
    const game = createEngine({ map: maps[0], maps, spawn: start, player: { collisionBox: BOX }, objectTypes: [solidCrate] })
    game.player.setCollisionPosition(start.x * TILE + 2, start.y * TILE + 4)
    const walk = async (name: string) => {
      game.press(name)
      for (let step = 0; step < 10; step += 1) {
        game.advance(0.05)
        await game.settle()
      }
      game.release(name)
    }
    await walk(key)
    return { ...game, walk }
  }

  it('enters through a free cell', async () => {
    const { mapId } = await cross({}, [{ x: entry.x === 4 ? 3 : entry.x, y: entry.y === 4 ? 3 : entry.y }])
    expect(mapId()).toBe(2)
  })

  it.each([
    ['a solid tile', {}, [entry]],
    ['a solid object', { objects: [makeObject('a', 'crate', entry.x, entry.y)] }, []],
    ['a border that is too short', { width: side === 'east' || side === 'west' ? 6 : 4, height: side === 'east' || side === 'west' ? 4 : 6 }, []],
  ])('stays on the map in front of %s and can walk away', async (_name, overrides, solid) => {
    const { mapId, engine, player, walk } = await cross(overrides, solid)
    expect(mapId()).toBe(1)
    expect(engine['activeTransition']).toBeNull()
    const position = [player.collisionX, player.collisionY]
    for (const value of position) {
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThanOrEqual(SIZE.width * TILE - 10)
    }

    await walk(back)
    expect([player.collisionX, player.collisionY]).not.toEqual(position)
    expect(mapId()).toBe(1)
  })
})
