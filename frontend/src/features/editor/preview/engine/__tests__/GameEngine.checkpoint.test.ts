import { expect, it, vi } from 'vitest'
import { makeEvent, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import { createEngine, groupMap, TILE } from './harness/createEngine'

const checkpoint = (x: number, activation = 'on_enter') => makeEvent(x, x, 1, {
  type: 'checkpoint', properties: { activation },
})

function setup(blocked: number[][] = []) {
  const block = makeObject('block', 'crate', 0, 0)
  const map = groupMap(1, 0, 0, { objects: blocked.map(([x, y], i) => {
    const spikes = makeObject(String(i), 'spikes', x, y)
    return { ...spikes, properties: { ...spikes.properties, resetBehavior: 'on_respawn' as const } }
  }) })
  const other = groupMap(2, 0, 0, { mapGroupId: 9, objects: [
    { ...block, properties: { ...block.properties, resetBehavior: 'on_group_exit' } },
    makeObject('danger', 'spikes', 3, 2),
  ] })
  const warp = makeEvent(4, 3, 1, { properties: {
    activation: 'on_enter', destination: { mapId: 2, x: 1, y: 1 },
  } })
  const game = createEngine({
    map, maps: [map, other], events: [checkpoint(1), checkpoint(2, 'on_interact'), warp],
    objectTypes: [makeObjectType('crate', 'crate', 0), { ...makeObjectType('spikes', 'spikes', 0), category: 'hazard' }],
  })
  // The hazards have been removed during play. Respawning brings them back.
  game.engine['map'].objects = []
  const stand = (x: number, y = 1) => {
    game.player.setPosition(x * TILE, y * TILE)
    game.advance(0.02)
  }
  return {
    ...game, stand,
    location: () => [game.mapId(), game.player.tileX, game.player.tileY],
    async leave() {
      stand(1)
      stand(3)
      await game.settle()
      game.advance(0.5)
      expect(game.mapId()).toBe(2)
    },
    die() {
      game.state.health.currentHalfHearts = 1
      stand(3, 2)
      expect(game.state.health.currentHalfHearts).toBe(6)
    },
  }
}

it('TESS-428: activation gives brief feedback, the latest checkpoint wins and a fresh run has none', () => {
  const game = setup()
  const text = vi.spyOn(game.engine['ctx'], 'fillText')
  game.stand(1)
  game.engine['render']()
  expect(text.mock.calls.some(([label]) => label === 'Checkpoint activated')).toBe(true)
  text.mockClear()
  game.advance(2)
  game.engine['render']()
  expect(text.mock.calls.some(([label]) => label === 'Checkpoint activated')).toBe(false)
  game.player.direction = 'right'
  game.tap('k')
  game.advance(0.02)
  game.engine['hurt'](6)
  expect(game.location()).toEqual([1, 2, 1])
  const fresh = setup()
  fresh.engine['hurt'](6)
  expect(fresh.location()).toEqual([1, 0, 0])
})

it('TESS-428: dying across groups restores the checkpoint, resets the group and keeps inventory', async () => {
  const game = setup()
  await game.leave()
  game.state.inventory.rupees = 42
  game.state.inventory.smallKeys[9] = 2
  game.find('block').x = 2
  const dungeon = game.engine['map']
  game.die()
  expect(game.location()).toEqual([1, 1, 1])
  expect(dungeon.objects[0].x).toBe(0)
  expect(game.state.inventory.rupees).toBe(42)
  expect(game.state.inventory.smallKeys[9]).toBe(2)
  expect(game.request).toHaveBeenCalledTimes(2)
})

it.each([false, true])('TESS-428: blocked checkpoint with every tile unsafe = %s', async allBlocked => {
  const home = groupMap(1, 0, 0)
  const cells = allBlocked
    ? Array.from({ length: home.width * home.height }, (_, i) => [i % home.width, Math.floor(i / home.width)])
    : [[1, 1]]
  const game = setup(cells)
  await game.leave()
  game.die()
  expect(game.location()).toEqual(allBlocked ? [2, 1, 1] : [1, 1, 0])
})

it('TESS-461: remembers all reached checkpoints on other maps', async () => {
  const game = setup()
  await game.leave()
  expect([...game.engine['reachedCheckpoints']]).toEqual([1])
})
