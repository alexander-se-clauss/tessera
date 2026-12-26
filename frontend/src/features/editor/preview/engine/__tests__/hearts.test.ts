import { describe, expect, it } from 'vitest'
import { drawHud, HUD_REGIONS, type HudValues } from '../hud'
import { PIXEL_COLORS } from '../pixelArt'
import { PlayerState } from '../PlayerState'
import { pixelCanvas } from './harness/pixelCanvas'

/** In the middle of the 16 px. */
const SINGLE_ROW_Y = 4

function setup(currentHearts: number, maxHearts: number) {
  const state = new PlayerState()
  state.health = { currentHalfHearts: currentHearts * 2, maxHalfHearts: maxHearts * 2 }
  const canvas = pixelCanvas()
  const render = (values: Partial<HudValues> = {}) => (
    drawHud(canvas.ctx, { health: state.health, rupees: 0, smallKeys: 0, hasBossKey: false, isDungeon: false, slots: [null, null], ...values })
  )
  render()
  return { ...canvas, state, render }
}

/** What each of the 20 places in the HUD shows, read from a pixel in both halves of the heart. */
function shownHearts({ at, state }: ReturnType<typeof setup>): string[] {
  const top = state.health.maxHalfHearts > 20 ? HUD_REGIONS.hearts.y : SINGLE_ROW_Y
  const fills: Record<string, string> = { [PIXEL_COLORS.red]: 'r', [PIXEL_COLORS.shade]: '-', [PIXEL_COLORS.paper]: ' ' }
  return Array.from({ length: 20 }, (_, index) => {
    const x = HUD_REGIONS.hearts.x + (index % 10) * 8
    const y = top + Math.floor(index / 10) * 7
    return fills[at(x + 2, y + 2)] + fills[at(x + 4, y + 2)]
  }).filter((heart) => heart !== '  ')
}

describe('the hearts in the HUD', () => {
  it.each([
    [0, 3, ['--', '--', '--']],
    [0.5, 3, ['r-', '--', '--']],
    [2.5, 3, ['rr', 'rr', 'r-']],
    [3, 3, ['rr', 'rr', 'rr']],
    [1, 1, ['rr']],
    [8.5, 10, [...Array(8).fill('rr'), 'r-', '--']],
    [10, 10, Array(10).fill('rr')],
    [10.5, 11, [...Array(10).fill('rr'), 'r-']],
    [16.5, 17, [...Array(16).fill('rr'), 'r-']],
    [9.5, 20, [...Array(9).fill('rr'), 'r-', ...Array(10).fill('--')]],
    [19.5, 20, [...Array(19).fill('rr'), 'r-']],
    [20, 20, Array(20).fill('rr')],
  ])('show %s of %s', (current, max, expected) => {
    expect(shownHearts(setup(current, max))).toEqual(expected)
  })

  it('follow damage and healing with the next picture', () => {
    const game = setup(3, 3)
    game.state.takeDamage(1)
    game.render()
    expect(shownHearts(game)).toEqual(['rr', 'rr', 'r-'])
    game.state.takeDamage(1)
    game.render()
    expect(shownHearts(game)).toEqual(['rr', 'rr', '--'])
    game.state.heal(1)
    game.render()
    expect(shownHearts(game)).toEqual(['rr', 'rr', 'r-'])
  })

  it('are never a number', () => {
    for (let halves = 1; halves <= 40; halves += 1) {
      const { findText } = setup(halves / 2, Math.ceil(halves / 2))
      expect(findText(`${halves / 2}/${Math.ceil(halves / 2)}`)).toBeNull()
    }
    // More than the player can have still stays within the two rows.
    const tooMany = setup(30, 30)
    expect(shownHearts(tooMany)).toEqual(Array(20).fill('rr'))
    expect(tooMany.findText('30/30')).toBeNull()
  })
})

it.each([[0, 3], [10, 10], [10.5, 11], [20, 20]])('keeps %s of %s hearts, both slots, both keys and the rupees in their places', (current, max) => {
  const { render, bounds, findText } = setup(current, max)
  // The art fills all 16×16 px.
  const slot = { id: 'a', name: 'A', icon: null, art: Array(16).fill('r'.repeat(16)) }
  render({ rupees: 9999, smallKeys: 1000, hasBossKey: true, slots: [slot, slot] })
  const regions = Object.values(HUD_REGIONS)
  for (const a of regions) {
    for (const b of regions) {
      if (a !== b) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true)
    }
  }
  const outside = bounds((color, x, y) => color !== '' && color !== PIXEL_COLORS.paper
    && !regions.some((region) => x >= region.x && x < region.x + region.width && y >= region.y && y < region.y + region.height))
  expect(outside).toBeNull()
  // The playfield below is untouched.
  expect(bounds((color, _x, y) => color !== '' && y >= 16)).toBeNull()
  expect([findText('9999'), findText('99+'), findText('J'), findText('L')]).not.toContain(null)
})
