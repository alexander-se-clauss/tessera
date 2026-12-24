import { expect, it, vi } from 'vitest'
import { makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import { createEngine } from './harness/createEngine'

/** The player looks at a door and has one key. */
function setup() {
  const door = makeObject('a', 'door', 1, 0)
  door.properties.interaction = { type: 'door' }
  const game = createEngine({ map: makeMap(1, 'Test', { objects: [door] }), objectTypes: [makeObjectType('door', 'door', 0)] })
  game.player.direction = 'right'
  game.state.addSmallKey(-1)
  return {
    ...game,
    frame: () => game.advance(0.02),
    keys: () => game.state.inventory.smallKeys[-1],
    menuOpen: () => game.engine['menuOpen'],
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
