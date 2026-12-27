import { expect, it, vi } from 'vitest'
import { makeEvent } from '../../../__tests__/harness/fixtures'
import { createEngine, groupMap } from './harness/createEngine'

it('TESS-431: death freezes play until one Respawn and discards input held across the choice', () => {
  const onOutcome = vi.fn()
  const game = createEngine({ api: { onOutcome }, events: [
    makeEvent(1, 1, 1, { type: 'checkpoint', properties: { activation: 'on_enter' } }),
  ] })
  game.player.setCollisionPosition(16, 16)
  game.advance(0.02)
  game.player.setCollisionPosition(32, 16)
  game.engine['hurt'](6)
  game.engine.finishRun({ kind: 'victory', message: 'Too late' })
  game.press('d')
  game.advance(1)
  expect(onOutcome.mock.calls).toEqual([[{ kind: 'death' }]])
  expect(game.state.health.currentHalfHearts).toBe(0)
  expect(game.player.collisionX).toBe(32)
  game.engine.respawn()
  game.advance(0.1)
  expect(game.player.collisionX).toBe(16)
  game.state.takeDamage(1)
  game.engine.respawn()
  expect(game.state.health.currentHalfHearts).toBe(5)
})

it('TESS-431: a late warp cannot displace a respawn and new travel still works', async () => {
  const maps = [groupMap(1, 0, 0), groupMap(2, 1, 0)]
  const game = createEngine({ map: maps[0], maps, api: { onOutcome: vi.fn() } })
  const target = { mapId: 2, x: 1, y: 1 }
  const trip = game.engine['warp'](target)
  game.engine['hurt'](6)
  expect(game.request.mock.calls[0][1]?.signal?.aborted).toBe(true)
  game.engine.respawn()
  expect(await trip).toBe(false)
  expect(game.mapId()).toBe(1)
  expect(await game.engine['warp'](target)).toBe(true)
  game.advance(0.5)
  expect(game.mapId()).toBe(2)
})
