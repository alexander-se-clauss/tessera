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
    drawHud(canvas.ctx, { health: state.health, rupees: 0, smallKeys: 0, hasBossKey: false, isDungeon: false, ...values })
  )
  render()
  return { ...canvas, state, render }
}

/** What each of the 16 places in the HUD shows, read from a pixel in both halves of the heart. */
function shownHearts({ at, state }: ReturnType<typeof setup>): string[] {
  const top = state.health.maxHalfHearts > 16 ? HUD_REGIONS.hearts.y : SINGLE_ROW_Y
  const fills: Record<string, string> = { [PIXEL_COLORS.red]: 'r', [PIXEL_COLORS.shade]: '-', [PIXEL_COLORS.paper]: ' ' }
  return Array.from({ length: 16 }, (_, index) => {
    const x = HUD_REGIONS.hearts.x + (index % 8) * 8
    const y = top + Math.floor(index / 8) * 7
    return fills[at(x + 2, y + 2)] + fills[at(x + 4, y + 2)]
  }).filter((heart) => heart !== '  ')
}

describe('the hearts in the HUD', () => {
  it.each([
    [0, 3, ['--', '--', '--']],
    [0.5, 3, ['r-', '--', '--']],
    [2.5, 3, ['rr', 'rr', 'r-']],
    [3, 3, ['rr', 'rr', 'rr']],
    [8.5, 10, [...Array(8).fill('rr'), 'r-', '--']],
    [16, 16, Array(16).fill('rr')],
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

  it.each([
    [16.5, 17, '16.5/17', 'rr'],
    [0.5, 17, '0.5/17', 'r-'],
    [999.5, 1000, '999.5/1000', 'rr'],
    [9999.5, 9999.5, '9999.5/9999.5', 'rr'],
    [12345.5, 20000, '12K/20K', 'rr'],
  ])('are a number for %s of %s', (current, max, text, heart) => {
    const game = setup(current, max)
    expect(game.at(HUD_REGIONS.hearts.x + 2, SINGLE_ROW_Y + 2)).toBe(PIXEL_COLORS.red)
    expect(game.at(HUD_REGIONS.hearts.x + 4, SINGLE_ROW_Y + 2)).toBe(heart === 'rr' ? PIXEL_COLORS.red : PIXEL_COLORS.shade)
    expect(game.findText(text)).not.toBeNull()
  })

  it('are only a number above 16', () => {
    expect(setup(16, 16).findText('16/16')).toBeNull()
  })
})

it.each([[0, 3], [16, 16], [16.5, 17], [9999.5, 9999.5]])('keeps %s of %s hearts, both keys and the rupees in their places', (current, max) => {
  const { render, bounds, findText } = setup(current, max)
  render({ rupees: 9999, smallKeys: 1000, hasBossKey: true })
  const regions = Object.values(HUD_REGIONS)
  const outside = bounds((color, x, y) => color !== '' && color !== PIXEL_COLORS.paper
    && !regions.some((region) => x >= region.x && x < region.x + region.width && y >= region.y && y < region.y + region.height))
  expect(outside).toBeNull()
  // The playfield below is untouched.
  expect(bounds((color, _x, y) => color !== '' && y >= 16)).toBeNull()
  expect([findText('9999'), findText('99+')]).not.toContain(null)
})
