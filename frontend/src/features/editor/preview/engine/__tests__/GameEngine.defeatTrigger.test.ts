// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { EnemyReturn, ObjectInstanceProperties, ObjectType, PlacedEnemy } from '../../../model/types'
import type { EnemyKind } from '../EnemyEntity'
import { createEngine, groupMap, TILE } from './harness/createEngine'
import { enemy, kind, SWORD } from './harness/enemies'

const plain = makeObjectType('door', 'door', 0)
const door: ObjectType = {
  ...plain,
  config: {
    ...plain.config, isStateful: true,
    stateDefs: [
      { id: 'closed', name: 'Closed', sprite: { tileIndex: 0 }, collision: 'solid' },
      { id: 'open', name: 'Open', sprite: { tileIndex: 0 }, collision: 'passable' },
    ],
  },
}

const sender = (type: string, x: number, y: number, triggerId: string | null = 'won'): PlacedEnemy => ({ ...enemy(type, x, y), triggerId })

/** Two maps side by side. The door at 0,0 of the first one opens after the trigger "won". */
function setup(enemies: PlacedEnemy[], { returns = 'on_room_exit' as EnemyReturn, resetBehavior = 'never' as ObjectInstanceProperties['resetBehavior'], kinds = {} as Record<string, Partial<EnemyKind>> } = {}) {
  const object = makeObject('door', 'door', 0, 0)
  const properties = { ...object.properties, listener: { triggerId: 'won', targetStateId: 'open' }, resetBehavior }
  const maps = [groupMap(1, 0, 0, { enemies, objects: [{ ...object, properties }] }), groupMap(2, 1, 0)]
  const game = createEngine({
    map: maps[0], maps, objectTypes: [door], ...SWORD, spawn: { x: 0, y: 3 },
    enemyKinds: new Map(Object.entries({ slime: {}, ...kinds }).map(([id, changes]) => [id, kind({ type: 'stand' }, { returns, ...changes })])),
  })
  const spy = vi.spyOn(game.engine as unknown as { fireTrigger: (id?: string | null) => void }, 'fireTrigger')
  const walkTo = async (key: string, mapId: number) => {
    game.press(key)
    game.advance(0.02)
    await game.settle()
    for (let step = 0; step < 400 && game.mapId() !== mapId; step += 1) game.advance(0.02)
    game.release(key)
    expect(game.mapId()).toBe(mapId)
    game.advance(0.1)
  }
  return {
    ...game,
    fired: () => spy.mock.calls.flatMap(([id]) => id ?? []),
    door: () => game.find('door').properties.currentState ?? 'closed',
    /** Strikes from the cell to the right. */
    strikeFrom(x: number, y: number) {
      game.player.setCollisionPosition(x * TILE, y * TILE)
      game.player.direction = 'right'
      game.tap('j')
      game.advance(0.3)
    },
    async leaveAndReturn() {
      game.player.setCollisionPosition(4 * TILE, 3 * TILE)
      await walkTo('d', 2)
      await walkTo('a', 1)
    },
  }
}

describe('TESS-415: trigger after the defeat of enemies', () => {
  it('is sent by one enemy at its defeat, not before', () => {
    const game = setup([sender('slime', 2, 1)], { kinds: { slime: { hitPoints: 2 } } })
    game.strikeFrom(1, 1)
    expect([game.fired(), game.door()]).toEqual([[], 'closed'])
    game.strikeFrom(1, 1)
    expect([game.fired(), game.door()]).toEqual([['won'], 'open'])
  })

  it('is not sent by an enemy without an ID', () => {
    const game = setup([sender('slime', 2, 1, null), sender('slime', 2, 3, '')])
    game.strikeFrom(1, 1)
    game.strikeFrom(1, 3)
    expect(game.fired()).toEqual([])
  })

  it.each([[[0, 1, 2]], [[2, 0, 1]], [[1, 2, 0]]])('is sent once after the last of three, in the order %s', (order) => {
    const rows = [0, 2, 3]
    // Another enemy without the ID does not count.
    const game = setup([...rows.map((y) => sender('slime', 3, y)), sender('slime', 4, 1, 'other')])
    for (const [index, enemyIndex] of order.entries()) {
      expect([game.fired(), game.door()]).toEqual([[], 'closed'])
      game.strikeFrom(2, rows[enemyIndex])
      expect(game.fired()).toHaveLength(index === 2 ? 1 : 0)
    }
    expect(game.door()).toBe('open')
  })

  it('is sent once if one strike defeats two', () => {
    const game = setup([sender('slime', 2, 1), sender('slime', 3, 1)])
    game.strikeFrom(1, 1)
    expect(game.engine['livingEnemies']).toEqual([])
    expect(game.fired()).toEqual(['won'])
  })

  it('does not wait for an enemy whose type is missing', () => {
    const game = setup([sender('slime', 2, 1), sender('deleted', 4, 3)])
    game.strikeFrom(1, 1)
    expect(game.fired()).toEqual(['won'])
  })
})

describe('TESS-415: enemies that return', () => {
  it.each([['never', 'open'], ['on_room_exit', 'closed']] as const)('send it again after leaving the map, with a door that resets %s', async (resetBehavior, afterReturn) => {
    const game = setup([sender('slime', 2, 1), sender('slime', 3, 1)], { resetBehavior })
    game.strikeFrom(1, 1)
    expect(game.door()).toBe('open')

    await game.leaveAndReturn()
    expect(game.engine['livingEnemies']).toHaveLength(2)
    expect([game.fired(), game.door()]).toEqual([['won'], afterReturn])

    game.strikeFrom(1, 1)
    expect([game.fired(), game.door()]).toEqual([['won', 'won'], 'open'])
  })

  it('send it without the ones that stay defeated', async () => {
    const game = setup([sender('slime', 2, 1), sender('boss', 2, 3)], { kinds: { boss: { returns: 'never' } } })
    game.strikeFrom(1, 1)
    game.strikeFrom(1, 3)
    await game.leaveAndReturn()
    expect(game.engine['livingEnemies'].map(({ id }) => id)).toEqual(['slime-2-1'])
    game.strikeFrom(1, 1)
    expect(game.fired()).toEqual(['won', 'won'])
  })

  it('send nothing when the player respawns', () => {
    const game = setup([sender('slime', 2, 1), sender('slime', 2, 3)], { returns: 'on_respawn' })
    game.strikeFrom(1, 1)
    game.state.takeDamage(99)
    game.engine['handleGameOver']()
    expect(game.engine['livingEnemies']).toHaveLength(2)
    game.strikeFrom(1, 3)
    expect(game.fired()).toEqual([])
  })
})
