// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import { drawPauseMenu } from '../pauseMenuDrawing'
import { hudValues } from '../hud'
import { createEngine } from './harness/createEngine'
import { pixelCanvas } from './harness/pixelCanvas'

/** The game with the page "Wearables" open. */
function setup() {
  const game = createEngine()
  const { engine } = game
  const press = (...keys: string[]) => {
    for (const key of keys) {
      game.tap(key)
      game.advance(0.02)
    }
  }
  const { wearables, items } = engine['menu']
  press('Backspace', 'e')
  return {
    ...game,
    press,
    items,
    worn: () => wearables.rows.map(({ options }, row) => options[wearables.worn[row]].name),
    shows: (text: string) => {
      const canvas = pixelCanvas()
      drawPauseMenu(canvas.ctx, engine['menu'], hudValues(game.state, engine['map'], []))
      return canvas.findText(text) !== null
    },
  }
}

it('changes the tunic and the boots independently', () => {
  const { press, worn } = setup()
  expect(worn()).toEqual(['Green tunic', 'Leather boots'])
  press('d', 'Enter')
  expect(worn()).toEqual(['Blue tunic', 'Leather boots'])
  press('ArrowDown', 'Enter')
  expect(worn()).toEqual(['Blue tunic', 'Winter boots'])
  press('ArrowUp', 'ArrowLeft', 'Enter')
  expect(worn()).toEqual(['Green tunic', 'Winter boots'])
})

it('changes nothing before Enter, and never wears something that is locked', () => {
  const { press, worn, shows } = setup()
  press('d')
  expect([worn()[0], shows('BLUE TUNIC'), shows('WORN')]).toEqual(['Green tunic', true, false])
  press('d')
  expect(shows('RED TUNIC - LOCKED')).toBe(true)
  press('Enter')
  expect([worn()[0], shows('RED TUNIC - LOCKED')]).toEqual(['Green tunic', true])
  press('d')
  expect(shows('GREEN TUNIC - WORN')).toBe(true)
})

it('keeps the choice when the menu closes, together with both slots, and forgets it in a new preview', () => {
  const { press, worn, items } = setup()
  press('q', '1', 'd', '2')
  const slots = items.slots
  press('e', 's', 'd', 'Enter', 'Backspace', 'Backspace', 'e')
  expect(worn()).toEqual(['Green tunic', 'Winter boots'])
  expect([slots.map((item) => item?.name), items.slots]).toEqual([['Bow', 'Bomb'], slots])
  expect(setup().worn()).toEqual(['Green tunic', 'Leather boots'])
})

it('shows its keys, both rows and that they are examples', () => {
  const { shows } = setup()
  for (const text of ['TUNIC', 'BOOTS', 'DEMO', 'WASD', 'ENTER', 'WEAR']) expect(shows(text), text).toBe(true)
})
