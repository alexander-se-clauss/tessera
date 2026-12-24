// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { GameMap, ObjectType } from '../../../model/types'
import { createEngine, groupMap, TILE } from './harness/createEngine'

const spikes: ObjectType = { ...makeObjectType('spikes', 'spikes', 0), category: 'hazard' }

it.each([
  ['the default box', { offsetX: 2, offsetY: 6, width: 12, height: 10 }, { width: 16, height: 16 }],
  ['a box at the feet of a tall sprite', { offsetX: 2, offsetY: 22, width: 12, height: 10 }, { width: 16, height: 32 }],
])('starts and respawns with %s in the tile of the entry point', (_name, collisionBox, frame) => {
  const { player, state, press, release, advance } = createEngine({
    map: makeMap(1, 'Test', { width: 10, height: 10, objects: [makeObject('a', 'spikes', 6, 3)] }),
    objectTypes: [spikes], spawn: { x: 3, y: 3 }, player: { collisionBox }, frame,
  })
  const start = [player.collisionX, player.collisionY]
  expect(start).toEqual([3 * TILE, 3 * TILE])
  expect([player.tileX, player.tileY]).toEqual([3, 3])

  state.health.currentHalfHearts = 1
  press('d')
  advance(0.5)
  expect(player.tileX).toBe(5)
  while (state.health.currentHalfHearts === 1) advance(0.02)
  release('d')

  expect(state.health.currentHalfHearts).toBe(6)
  expect([player.collisionX, player.collisionY]).toEqual(start)
})

describe('on a neighboring map', () => {
  const SIZE = { width: 10, height: 10 }
  const lethal = (id: string, x: number, y: number) => {
    const object = makeObject(id, 'spikes', x, y)
    return { ...object, properties: { ...object.properties, damageHalfHearts: 6 } }
  }

  /** The preview starts at 8,8 of the first map. The player enters the second one in the row at 20 px. */
  async function enter(neighbor: Partial<GameMap>, collision: Array<[number, number]> = []) {
    const maps = [
      groupMap(1, 0, 0, SIZE),
      groupMap(2, 1, 0, { ...SIZE, ...neighbor }, { collision: collision.map(([x, y]) => ({ x, y, tilesetId: null, tileIndex: 0 })) }),
    ]
    const game = createEngine({
      map: maps[0], maps, objectTypes: [spikes], spawn: { x: 8, y: 8 },
      player: { collisionBox: { offsetX: 0, offsetY: 0, width: 12, height: 10 } },
    })
    const position = () => [game.player.collisionX, game.player.collisionY]
    game.player.setCollisionPosition(SIZE.width * TILE - 12, 20)
    game.press('d')
    game.advance(0.02)
    await game.settle()
    game.release('d')
    game.advance(0.34)
    expect(game.mapId()).toBe(2)
    return {
      ...game,
      position,
      walkIntoSpikes: () => {
        game.press('d')
        game.advance(1)
        game.release('d')
      },
    }
  }

  it.each<[string, Partial<GameMap>]>([
    ['of the same size', {}],
    ['smaller than the first map', { width: 5, height: 4 }],
  ])('respawns where the player entered a map %s', async (_name, size) => {
    const { player, position, walkIntoSpikes, engine } = await enter({ ...size, objects: [lethal('a', 3, 1)] })
    expect(position()).toEqual([0, 20])
    player.setCollisionPosition(30, 20)
    engine['handleGameOver']()
    expect(position()).toEqual([0, 20])
    player.setCollisionPosition(30, 20)
    walkIntoSpikes()
    expect(player.collisionX).toBeLessThan(3 * TILE)
  })

  it('respawns at the spawn point of the map', async () => {
    const { engine, position } = await enter({ spawnPoint: { x: 4, y: 5 } })
    engine['handleGameOver']()
    expect(position()).toEqual([4 * TILE, 5 * TILE])
  })

  it('respawns in the nearest safe cell when a hazard is at the entrance', async () => {
    const { advance, position, state } = await enter({ objects: [lethal('a', 0, 1)] }, [[1, 1], [0, 0]])
    advance(0.02)
    // 0,1 is lethal, 1,1 and 0,0 are solid.
    expect(position()).toEqual([0, 2 * TILE])
    advance(1)
    expect([position(), state.health.currentHalfHearts]).toEqual([[0, 2 * TILE], 6])
  })

  it('uses the last entrance after returning to the first map', async () => {
    const { advance, engine, mapId, position, press, release, settle } = await enter({})
    press('a')
    advance(0.02)
    await settle()
    release('a')
    advance(0.34)
    expect(mapId()).toBe(1)
    engine['handleGameOver']()
    expect(position()).toEqual([SIZE.width * TILE - 12, 20])
  })
})
