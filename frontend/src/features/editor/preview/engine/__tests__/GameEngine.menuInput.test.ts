import { describe, expect, it, vi } from 'vitest'
import { makeMap, makeKeyDoorType, makeObject } from '../../../__tests__/harness/fixtures'
import { createEngine, groupMap } from './harness/createEngine'

/** The player looks at a door and has one key. */
function setup() {
  const door = makeObject('a', 'door', 1, 0)
  const game = createEngine({ map: makeMap(1, 'Test', { objects: [door] }), objectTypes: [makeKeyDoorType('door')] })
  game.player.direction = 'right'
  game.state.addSmallKey(-1)
  return {
    ...game,
    frame: () => game.advance(0.02),
    keys: () => game.state.inventory.smallKeys[-1],
    menuOpen: () => game.engine['menu'].isOpen,
  }
}

it('ignores an action that was pressed in the menu', () => {
  const { tap, frame, keys, menuOpen } = setup()
  tap('Backspace')
  frame()
  expect(menuOpen()).toBe(true)
  tap('k')
  frame()
  tap('Backspace')
  frame()
  frame()
  expect([menuOpen(), keys()]).toEqual([false, 1])

  tap('k')
  frame()
  expect(keys()).toBe(0)
})

it('ignores an action in the same frame in which the menu closes', () => {
  const { tap, frame, keys, menuOpen } = setup()
  tap('Backspace')
  frame()
  tap('k')
  tap('Backspace')
  frame()
  frame()
  expect([menuOpen(), keys()]).toEqual([false, 1])
})

it('ignores keys that were pressed during a pause', () => {
  const frames = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1)
  const { engine, tap, frame, keys, menuOpen } = setup()
  engine.start()
  engine.pause()
  tap('k')
  tap('Backspace')
  engine.resume()
  frame()
  expect([menuOpen(), keys()]).toEqual([false, 1])

  tap('k')
  frame()
  expect(keys()).toBe(0)
  frames.mockRestore()
})

it('still walks with a key that is held while the menu closes', () => {
  const { tap, press, frame, player } = setup()
  tap('Backspace')
  frame()
  press('s')
  tap('Backspace')
  frame()
  frame()
  expect(player.pixelY).toBeGreaterThan(0)
})

describe('the pages', () => {

  function open() {
    const game = setup()
    const page = () => (game.engine['menu'].isOpen ? game.engine['menu'].page : null)
    const type = (...keys: string[]) => {
      for (const key of keys) {
        game.tap(key)
        game.frame()
      }
      return page()
    }
    type('Backspace')
    return { ...game, page, type }
  }

  it('change with Q and E in both directions, around the end', () => {
    const { page, type } = open()
    expect(page()).toBe('items')
    expect(['e', 'e', 'e'].map((key) => type(key))).toEqual(['wearables', 'map', 'items'])
    expect(['q', 'q', 'q'].map((key) => type(key))).toEqual(['map', 'wearables', 'items'])
    expect(type('E')).toBe('wearables')
  })

  it.each(['items', 'wearables', 'map'])('close with Backspace from "%s", and open with the items again', (name) => {
    const { page, type } = open()
    while (page() !== name) type('e')
    expect(type('Backspace')).toBeNull()
    expect(type('Backspace')).toBe('items')
  })

  it('change once while the key is held, and not after the window lost the focus', () => {
    const { page, frame } = open()
    const hold = (repeat: boolean) => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', repeat }))
    hold(false)
    hold(true)
    frame()
    hold(true)
    frame()
    expect(page()).toBe('wearables')
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'e' }))
    hold(false)
    window.dispatchEvent(new Event('blur'))
    frame()
    expect(page()).toBe('wearables')
  })

  it('handle keys of the same frame in their order, and none after closing', () => {
    const { frame, keys, page, tap } = open()
    for (const key of ['e', 'Backspace', 'k', 'q']) tap(key)
    frame()
    frame()
    expect([page(), keys()]).toEqual([null, 1])
    tap('Backspace')
    tap('e')
    frame()
    expect(page()).toBe('wearables')
  })

  it('stop the world, also a player who was walking', () => {
    const { advance, frame, player, press, release, tap, type } = open()
    type('Backspace')
    press('s')
    advance(0.1)
    const y = player.pixelY
    expect(y).toBeGreaterThan(0)
    tap('Backspace')
    advance(0.5)
    expect(player.pixelY).toBe(y)
    release('s')
    tap('Backspace')
    frame()
    advance(0.2)
    expect(player.pixelY).toBe(y)
  })
})

it('stops the change to the next map until it is closed', async () => {
  const maps = [groupMap(1, 0, 0), groupMap(2, 1, 0)]
  const game = createEngine({ map: maps[0], maps })
  game.press('d')
  while (!game.engine['pendingTransition']) game.advance(0.02)
  game.tap('Backspace')
  game.advance(0.02)
  await game.settle()
  game.advance(2)
  expect([game.mapId(), game.engine['menu'].isOpen]).toEqual([1, true])
  game.tap('Backspace')
  game.advance(2)
  expect(game.mapId()).toBe(2)
})
