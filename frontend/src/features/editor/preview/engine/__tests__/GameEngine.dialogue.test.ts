// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import { makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import { createEngine } from './harness/createEngine'

/** The player looks at a sign to the right. */
function setup(dialogue: string | undefined) {
  const sign = makeObject('sign', 'sign', 1, 0)
  sign.properties = { ...sign.properties, interaction: { type: 'talk' }, solidOverride: true, dialogue }
  const game = createEngine({ map: makeMap(1, 'Test', { objects: [sign] }), objectTypes: [makeObjectType('sign', 'sign', 0)] })
  game.player.direction = 'right'
  const { engine } = game
  return {
    ...game,
    act: () => { game.tap('k'); game.advance(0.02) },
    isOpen: () => engine['dialogue'].isOpen,
    text: () => {
      const fillText = vi.spyOn(engine['ctx'], 'fillText')
      engine['dialogueBox'].render(engine['dialogue'].view)
      const lines = fillText.mock.calls.map(([line]) => line)
      fillText.mockRestore()
      return lines
    },
  }
}

it('shows the text and closes with the action key, again and again', () => {
  const { act, advance, isOpen, text } = setup('Hello')
  for (let round = 0; round < 2; round += 1) {
    act()
    expect(text()).toEqual(['Hello', 'K close'])
    advance(1)
    expect(isOpen()).toBe(true)
    act()
    expect([isOpen(), text()]).toEqual([false, []])
  }
})

it.each([undefined, '', '  \n '])('shows nothing for the text %j', (dialogue) => {
  const { act, isOpen } = setup(dialogue)
  act()
  expect(isOpen()).toBe(false)
})

it('shows a long text page by page', () => {
  const { act, isOpen, text } = setup('1\n2\n3\n4')
  act()
  expect(text()).toEqual(['1', '2', '3', 'K next'])
  act()
  expect(text()).toEqual(['4', 'K close'])
  act()
  expect(isOpen()).toBe(false)
})

it('stops the player and the menu until it is closed', () => {
  const { act, advance, engine, player, press, tap } = setup('Hello')
  act()
  press('s')
  tap('Backspace')
  advance(0.5)
  expect([player.pixelY, engine['menu'].isOpen]).toEqual([0, false])
  act()
  advance(0.5)
  expect(player.pixelY).toBeGreaterThan(0)
  expect(engine['menu'].isOpen).toBe(false)
})

it('is gone after the preview was closed', () => {
  const first = setup('Hello')
  first.act()
  first.engine.stop()
  expect(setup('Hello').isOpen()).toBe(false)
})
