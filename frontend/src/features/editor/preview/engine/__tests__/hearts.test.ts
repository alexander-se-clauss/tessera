import { describe, expect, it } from 'vitest'
import { HudRenderer } from '../HudRenderer'
import { MenuRenderer } from '../MenuRenderer'
import { PlayerState } from '../PlayerState'
import { isInside, overlaps, panelLayout } from './harness/panelLayout'

const EMPTY = '#26313f'
const FILLED = '#d94b4b'

function layout(Panel: typeof HudRenderer | typeof MenuRenderer, currentHearts: number, maxHearts: number) {
  const state = new PlayerState()
  state.health = { currentHalfHearts: currentHearts * 2, maxHalfHearts: maxHearts * 2 }
  state.inventory.rupees = 9999
  state.inventory.smallKeys[1] = 9
  const { texts, rects, frames } = panelLayout(Panel, state)
  const hearts = rects.filter(({ color }) => color === EMPTY)
  return {
    texts,
    hearts,
    halves: rects.filter(({ color }) => color === FILLED).length,
    panel: frames[0] ?? { left: 0, top: 0, right: 160, bottom: 16 },
  }
}

describe.each([['HUD', HudRenderer], ['menu', MenuRenderer]] as const)('%s', (_name, Panel) => {
  it.each([
    [3, 2.5, 3, 5],
    [8, 8, 8, 16],
    [16, 15.5, 16, 31],
    [17, 16.5, 1, 2],
    [17, 0.5, 1, 1],
    [1000, 999.5, 1, 2],
  ])('shows %s hearts with %s filled inside the panel', (max, current, drawn, filledHalves) => {
    const { texts, hearts, halves, panel } = layout(Panel, current, max)
    expect([hearts.length, halves]).toEqual([drawn, filledHalves])
    const items = [...hearts, ...texts]
    items.forEach((item, index) => {
      expect(isInside(item, panel)).toBe(true)
      for (const other of items.slice(index + 1)) expect(overlaps(item, other)).toBe(false)
    })
  })
})

it('shows the number in the HUD only when the hearts do not fit', () => {
  const labels = (max: number) => layout(HudRenderer, max - 0.5, max).texts.map(({ text }) => text)
  expect(labels(16)).toEqual(['9', '9999'])
  expect(labels(17)).toEqual(['16.5/17', '9', '9999'])
})
