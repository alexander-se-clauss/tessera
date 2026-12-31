// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makeEnemyType } from '../../../__tests__/harness/fixtures'
import { NO_DROPS } from '../../../model/drops'
import { NEW_ENEMY_CONFIG } from '../../../model/enemies'
import type { SpriteAction } from '../../../model/spriteActions'
import type { EnemyConfig } from '../../../model/types'
import { loadEnemyKinds } from '../../spriteImages'
import { createEngine, groupMap, TILE } from './harness/createEngine'
import { enemy, sprite, SWORD } from './harness/enemies'

/** What migration V43 writes for a type without any settings. */
const CONVERTED: EnemyConfig = {
  moveSpeed: 2, collisionBox: { width: 12, height: 10, offsetX: 2, offsetY: 6 }, movement: { type: 'stand' }, touchDamage: 0, hitPoints: 1,
  immuneTags: [], senses: null, attacks: [], sounds: {}, drops: NO_DROPS,
}
const BITE: SpriteAction = { id: 'bite', name: 'Bite', sequences: { left: { steps: [{ id: 'l1', duration: 100, body: null, held: null }] } } }
const SIZE = { width: 8, height: 7 }

/** An enemy in the row of the player, who stands at 1,3 and whose sword reaches two cells to the right. */
async function play(config: EnemyConfig, x: number) {
  const load = async () => ({ naturalWidth: TILE, naturalHeight: TILE }) as HTMLImageElement
  const enemyKinds = await loadEnemyKinds([makeEnemyType('slime', 'Slime', { spriteId: Number(sprite.id), config })], [{ ...sprite, actions: [BITE] }], load)
  const maps = [groupMap(1, 0, 0, { ...SIZE, enemies: [enemy('slime', x, 3, 'left')] }), groupMap(2, 1, 0, SIZE)]
  // Every random number is 0: a drop with any chance would be rolled.
  const game = createEngine({ map: maps[0], maps, spawn: { x: 1, y: 3 }, enemyKinds, random: () => 0, ...SWORD })
  const slime = () => game.engine['enemies'][0]
  return { ...game, slime, at: () => [slime().collisionX / TILE, slime().collisionY / TILE], health: () => game.state.health.currentHalfHearts }
}

describe('TESS-544: enemies play with their configuration alone', () => {
  it('a converted one stands, only blocks, is defeated by one hit without drops, and is back after leaving the map', async () => {
    const game = await play(CONVERTED, 2)
    const health = game.health()
    game.press('d')
    game.advance(2)
    game.release('d')
    expect([game.at(), game.health(), game.slime().currentRange]).toEqual([[2, 3], health, null])

    game.tap('j')
    game.advance(0.3)
    expect(game.engine['enemies']).toEqual([])
    expect(game.engine['loot'].all).toEqual([])

    for (const [key, mapId] of [['d', 2], ['a', 1]] as const) {
      game.press(key)
      for (let tick = 0; tick < 300 && game.mapId() !== mapId; tick += 1) {
        game.advance(0.02)
        await game.settle()
      }
      game.release(key)
      expect(game.mapId()).toBe(mapId)
    }
    expect(game.at()).toEqual([2, 3])
  })

  it('a new one wanders and hurts on touch, but does not notice the player', async () => {
    const wandering = await play(NEW_ENEMY_CONFIG, 5)
    wandering.advance(3)
    expect(wandering.at()).not.toEqual([5, 3])
    expect(wandering.slime().currentRange).toBeNull()

    const touching = await play(NEW_ENEMY_CONFIG, 3)
    const health = touching.health()
    touching.press('d')
    touching.advance(0.4)
    expect(touching.health()).toBe(health - 1)
  })

  it('one with senses and an attack notices the player, follows and strikes', async () => {
    const game = await play({
      ...NEW_ENEMY_CONFIG, movement: { type: 'stand' }, touchDamage: 0, senses: { range: 6, giveUpRange: 7, needsClearView: true, reaction: 'follow', followSpeed: 3 },
      attacks: [{ id: 'a', name: 'Bite', range: 0.5, cooldown: 5000, sequence: [{ type: 'action', spriteActionId: 'bite', damage: 2, contactAreas: { l1: { x: -TILE, y: 0, width: TILE, height: TILE } } }] }],
    }, 5)
    const health = game.health()
    game.advance(0.5)
    expect(game.at()[0]).toBeLessThan(5)
    expect(game.slime().currentRange).toBe(7)
    game.advance(1.5)
    expect(game.health()).toBe(health - 2)
  })
})
