// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import { makeGroup } from '../../../__tests__/harness/fixtures'
import { HUD_ICON_NAMES } from '../../../model/hudSettings'
import { drawHud, HUD_REGIONS, type HudValues } from '../hud'
import { HUD_ICONS, type HudIconImages } from '../hudIcons'
import { createEngine, groupMap } from './harness/createEngine'
import { pixelCanvas } from './harness/pixelCanvas'

const custom = (...names: Array<keyof HudIconImages>): HudIconImages => (
  Object.fromEntries(names.map((name) => [name, { width: HUD_ICONS[name].width, height: HUD_ICONS[name].height }]))
)
const FULL: HudValues = { health: { currentHalfHearts: 5, maxHalfHearts: 8 }, rupees: 9999, smallKeys: 100, hasBossKey: true, isDungeon: true }

/** What the running game draws in the area of the HUD. */
function renderGame(hudIcons: HudIconImages | undefined, values: HudValues) {
  const { engine, state } = createEngine({ map: groupMap(1, 0, 0), mapGroups: [makeGroup(1, 'Cave', 'dungeon')], hudIcons, spawn: { x: 2, y: 3 } })
  state.health = { ...values.health }
  Object.assign(state.inventory, { rupees: values.rupees, smallKeys: { 1: values.smallKeys }, bossKeys: { 1: values.hasBossKey } })
  const canvas = pixelCanvas()
  // Everything that the HUD does not need is ignored.
  const ctx = new Proxy(canvas.ctx, { get: (target, name) => Reflect.get(target, name) ?? (() => {}) })
  Object.assign(engine, { ctx })
  const before = structuredClone({ health: state.health, inventory: state.inventory })
  engine['render']()
  expect({ health: state.health, inventory: state.inventory }).toEqual(before)
  return { pixels: canvas.pixels.slice(0, 160 * 16), images: canvas.images.filter(({ y }) => y < 16) }
}

it.each<[string, HudIconImages | undefined]>([
  ['drawn icons', undefined],
  ['mixed icons', custom('halfHeart', 'rupee')],
  ['only custom icons', custom(...HUD_ICON_NAMES)],
])('the game shows the same as the sample in the editor: %s', (_name, hudIcons) => {
  const sample = pixelCanvas(160, 16)
  drawHud(sample.ctx, FULL, hudIcons)
  const game = renderGame(hudIcons, FULL)
  expect(game.pixels.join()).toBe(sample.pixels.join())
  expect(game.images).toEqual(sample.images)
  expect(new Set(game.images.map(({ image }) => image)).size).toBe(Object.keys(hudIcons ?? {}).length)
})

it('keeps custom icons in their places and away from the numbers', () => {
  const { ctx, images, findText } = pixelCanvas(160, 16)
  drawHud(ctx, FULL, custom(...HUD_ICON_NAMES))
  const texts = [findText('9999')!, findText('99+')!]
  expect(texts).not.toContain(null)
  for (const icon of images) {
    const isInside = Object.values(HUD_REGIONS).some(({ x, y, width, height }) => (
      icon.x >= x && icon.x + icon.width <= x + width && icon.y >= y && icon.y + icon.height <= y + height
    ))
    expect(isInside, JSON.stringify(icon)).toBe(true)
    for (const text of texts) expect(icon.x + icon.width <= text.x || icon.x >= text.x + text.width).toBe(true)
  }
})
