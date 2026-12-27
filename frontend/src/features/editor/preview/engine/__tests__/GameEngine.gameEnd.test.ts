import { expect, it, vi } from 'vitest'
import { makeEvent } from '../../../__tests__/harness/fixtures'
import { createEngine, groupMap } from './harness/createEngine'
import { enemy, kind, SWORD } from './harness/enemies'

it('TESS-430: boss victory stops the strike, later listeners and repeated signals', () => {
  const boss = { ...enemy('boss', 2, 1), triggerId: 'won' }
  const listener = { activation: 'on_trigger', listener: { triggerId: 'won' } }
  const onOutcome = vi.fn()
  const game = createEngine({
    ...SWORD, api: { onOutcome }, spawn: { x: 1, y: 1 },
    map: groupMap(1, 0, 0, { enemies: [boss, enemy('boss', 3, 1)] }),
    enemyKinds: new Map([['boss', kind({ type: 'stand' })]]),
    events: [
      makeEvent(1, 0, 0, { type: 'game_end', properties: { ...listener, victoryMessage: 'Dungeon cleared!' } }),
      makeEvent(2, 1, 0, { type: 'checkpoint', properties: listener }),
    ],
  })
  game.player.direction = 'right'
  game.tap('j')
  game.advance(0.3)
  expect(onOutcome.mock.calls).toEqual([[{ kind: 'victory', message: 'Dungeon cleared!' }]])
  game.engine['fireTrigger']('won')
  game.press('d')
  game.tap('j')
  game.advance(2)
  expect(onOutcome).toHaveBeenCalledTimes(1)
  expect(game.engine['checkpoint']).toBeNull()
  expect(game.engine['livingEnemies']).toHaveLength(1)
  expect(game.player.tileX).toBe(1)
})

it('TESS-430: an action-key ending with empty text uses the default message', () => {
  const onOutcome = vi.fn()
  const game = createEngine({ api: { onOutcome }, events: [
    makeEvent(1, 0, 1, { type: 'game_end', properties: { activation: 'on_interact', victoryMessage: '  ' } }),
  ] })
  game.advance(0.1)
  expect(onOutcome).not.toHaveBeenCalled()
  game.tap('k')
  game.advance(0.1)
  expect(onOutcome).toHaveBeenCalledWith({ kind: 'victory', message: 'You won!' })
})
