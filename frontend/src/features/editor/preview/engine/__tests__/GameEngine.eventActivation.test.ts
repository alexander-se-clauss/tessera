// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { makeEvent } from '../../../__tests__/harness/fixtures'
import type { ResetBehavior } from '../../../model/types'
import { createEngine, groupMap, TILE } from './harness/createEngine'

const FRAME = 0.02
const EVENT = { x: 2, y: 1 }
const ENTER = { activation: 'on_enter' }
const ONCE = { oneTime: true }
const KEY = { interaction: { type: 'item', itemType: 'small_key', amount: 1, consume: true, triggerId: 'go' } }

/**
 * An event that sends "go" is at 2,1 of the map A (1). The player starts to the left of it and looks at it.
 * A and B (2) are in the same group, C (3) is in another one. They are side by side, 5x4 cells.
 */
function setup(...events: Array<Record<string, unknown>>) {
  const maps = [groupMap(1, 0, 0), groupMap(2, 1, 0), groupMap(3, 2, 0, { mapGroupId: 9 })]
  const game = createEngine({
    map: maps[0], maps, spawn: { x: 1, y: 1 },
    events: events.map((properties, index) => makeEvent(index + 1, EVENT.x, EVENT.y, {
      properties: { interaction: { type: 'trigger', triggerId: 'go' }, ...properties },
    })),
  })
  game.player.direction = 'right'
  const fire = vi.spyOn(game.engine as unknown as { fireTrigger: (id?: string | null) => void }, 'fireTrigger')
  const standAt = (x: number, y: number) => {
    game.player.setCollisionPosition(x * TILE, y * TILE)
    game.advance(FRAME)
  }
  return {
    ...game,
    sent: () => fire.mock.calls.flatMap(([id]) => id ?? []),
    use: () => { game.tap('k'); game.advance(FRAME) },
    enter: () => standAt(EVENT.x, EVENT.y),
    leave: () => { standAt(1, 1); game.player.direction = 'right' },
    async go(...path: Array<'east' | 'west'>) {
      for (const direction of path) {
        const before = game.mapId()
        game.player.setCollisionPosition(direction === 'east' ? 4 * TILE : 0, 2 * TILE)
        const key = direction === 'east' ? 'd' : 'a'
        game.press(key)
        game.advance(FRAME)
        await game.settle()
        game.release(key)
        game.advance(1)
        expect(game.mapId()).toBe(before + (direction === 'east' ? 1 : -1))
      }
    },
  }
}

describe('TESS-425: an event with the action key', () => {
  it('runs once per press, also while the key is held, and is the default', () => {
    const { advance, press, release, sent, use } = setup({})
    press('k')
    advance(1)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', repeat: true }))
    advance(1)
    release('k')
    expect(sent()).toEqual(['go'])
    use()
    expect(sent()).toEqual(['go', 'go'])
  })

  it('does not run when the player enters it', () => {
    const { enter, sent } = setup({})
    enter()
    expect(sent()).toEqual([])
  })

  it('is not covered by an event for entering', () => {
    const { sent, use } = setup({ interaction: { type: 'trigger', triggerId: 'key' } }, ENTER)
    use()
    expect(sent()).toEqual(['key'])
  })
})

describe('TESS-425: an event for entering', () => {
  it('runs once while the player walks onto it and stands still, and again after coming back', () => {
    const { advance, enter, leave, player, press, release, sent, use } = setup(ENTER)
    use()
    expect(sent()).toEqual([])
    press('d')
    advance(0.26)
    release('d')
    expect(player.tileX).toBe(EVENT.x)
    advance(2)
    use()
    expect(sent()).toEqual(['go'])
    leave()
    enter()
    expect(sent()).toEqual(['go', 'go'])
  })

  it('runs once for a player who is shifted onto it', () => {
    const { advance, engine, player, sent } = setup(ENTER)
    player.setCollisionPosition(1.6 * TILE, TILE)
    engine['hurt'](1, 'right')
    advance(1)
    expect(player.tileX).toBe(EVENT.x)
    expect(sent()).toEqual(['go'])
  })

  it('runs again after the player was on another map', async () => {
    const { enter, go, sent } = setup(ENTER)
    enter()
    await go('east', 'west')
    enter()
    expect(sent()).toEqual(['go', 'go'])
  })
})

describe('TESS-425: a one-time event', () => {
  it.each([['the action key', {}], ['entering', ENTER]])('runs only once with %s', (_name, activation) => {
    const { enter, leave, sent, use } = setup({ ...activation, ...ONCE })
    for (let count = 0; count < 3; count += 1) {
      use()
      enter()
      leave()
    }
    expect(sent()).toEqual(['go'])
  })

  it('is not used up without the item, and tries again only after coming back', () => {
    const { advance, engine, enter, leave, sent, state } = setup({ ...KEY, ...ENTER, ...ONCE })
    enter()
    engine['playerState'].addSmallKey(1)
    engine['playerState'].addSmallKey(1)
    advance(1)
    expect(sent()).toEqual([])
    leave()
    enter()
    leave()
    enter()
    expect(sent()).toEqual(['go'])
    expect(state.inventory.smallKeys).toEqual({ 1: 1 })
  })

  it('is not used up by a trigger without an ID', () => {
    const { engine, use } = setup({ interaction: { type: 'trigger', triggerId: '' }, ...ONCE })
    use()
    expect(engine['eventActivations']['used'].size).toBe(0)
  })

  it('is not used up by a press that an interruption drops', () => {
    const { advance, engine, leave, sent, tap, use } = setup(ONCE)
    engine['hurt'](1, 'left')
    tap('k')
    advance(1)
    expect(sent()).toEqual([])
    leave()
    use()
    expect(sent()).toEqual(['go'])
  })

  it.each<[ResetBehavior | undefined, Array<'east' | 'west'>, number]>([
    [undefined, ['east', 'east', 'west', 'west'], 1], ['never', ['east', 'east', 'west', 'west'], 1],
    ['on_room_exit', ['east', 'west'], 2], ['on_group_exit', ['east', 'west'], 1], ['on_group_exit', ['east', 'east', 'west', 'west'], 2],
    ['on_respawn', ['east', 'east', 'west', 'west'], 1],
  ])('with the reset "%s" has run after %j %i times', async (resetBehavior, path, times) => {
    const { enter, go, sent } = setup({ ...ENTER, ...ONCE, resetBehavior })
    enter()
    await go(...path)
    enter()
    expect(sent()).toHaveLength(times)
  })

  it.each<[ResetBehavior, number]>([['on_respawn', 2], ['never', 1], ['on_room_exit', 1], ['on_group_exit', 1]])('with the reset "%s" has run %i times after a respawn', (resetBehavior, times) => {
    const { advance, engine, enter, sent } = setup({ ...ENTER, ...ONCE, resetBehavior })
    enter()
    engine['handleGameOver']()
    advance(FRAME)
    enter()
    expect(sent()).toHaveLength(times)
  })

  it('resets on respawn also when the player is on another map', async () => {
    const { engine, enter, go, sent } = setup({ ...ENTER, ...ONCE, resetBehavior: 'on_respawn' })
    enter()
    await go('east')
    engine['handleGameOver']()
    await go('west')
    enter()
    expect(sent()).toHaveLength(2)
  })

  it('runs again in a new preview, because the saved event does not change', () => {
    const properties = { ...ENTER, ...ONCE }
    for (let count = 0; count < 2; count += 1) {
      const { engine, enter, sent } = setup(properties)
      enter()
      expect(sent()).toEqual(['go'])
      engine.stop()
    }
    expect(properties).toEqual({ ...ENTER, ...ONCE })
  })
})
