// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makeGroup } from '../../../__tests__/harness/fixtures'
import { DEFAULT_HUD_OPTIONS, HUD_ICON_NAMES, type HudOptions } from '../../../model/hudSettings'
import { drawHud, HUD_REGIONS, type HudValues } from '../hud'
import { HUD_ICONS, type HudIconImages } from '../hudIcons'
import { createEngine, groupMap } from './harness/createEngine'
import { pixelCanvas } from './harness/pixelCanvas'

const custom = (...names: Array<keyof HudIconImages>): HudIconImages => (
  Object.fromEntries(names.map((name) => [name, { width: HUD_ICONS[name].width, height: HUD_ICONS[name].height }]))
)
const FULL: HudValues = { health: { currentHalfHearts: 5, maxHalfHearts: 8 }, rupees: 9999, smallKeys: 100, hasBossKey: true, isDungeon: true, slots: [null, null] }

/** What the running game draws in the area of the HUD. */
function renderGame(hudIcons: HudIconImages | undefined, values: HudValues, hudOptions?: HudOptions) {
  const { engine, state } = createEngine({ map: groupMap(1, 0, 0), mapGroups: [makeGroup(1, 'Cave', 'dungeon')], hudIcons, hudOptions, spawn: { x: 2, y: 3 } })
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
    for (const text of texts) {
      expect(icon.x + icon.width <= text.x || icon.x >= text.x + text.width || icon.y + icon.height <= text.y || icon.y >= text.y + text.height).toBe(true)
    }
  }
})

describe('the options', () => {
  const draw = (options: Partial<HudOptions>, values: Partial<HudValues> = {}) => {
    const canvas = pixelCanvas(160, 16)
    drawHud(canvas.ctx, { ...FULL, ...values }, undefined, { ...DEFAULT_HUD_OPTIONS, ...options })
    return canvas
  }
  /** The parts in which something is drawn. */
  const parts = (canvas: ReturnType<typeof draw>) => Object.entries(HUD_REGIONS).filter(([, area]) => canvas.count('paper', area) < area.width * area.height).map(([name]) => name)

  it.each(Array.from({ length: 8 }, (_, bits) => [Boolean(bits & 1), Boolean(bits & 2), Boolean(bits & 4)]))('show health %s, rupees %s, keys %s', (showHealth, showRupees, showKeys) => {
    const options = { ...DEFAULT_HUD_OPTIONS, showHealth, showRupees, showKeys }
    const sample = draw(options)
    expect(parts(sample)).toEqual(['slots', ...(showKeys ? ['smallKeys', 'bossKey'] : []), ...(showRupees ? ['rupees'] : []), ...(showHealth ? ['hearts'] : [])])
    expect(renderGame(undefined, FULL, options).pixels.join()).toBe(sample.pixels.join())
  })

  it.each([
    ['a dungeon', {}, true, true], ['another place', {}, false, false], ['another place, with the option', { alwaysShowSmallKeys: true }, false, true],
    ['a dungeon, without keys', { alwaysShowSmallKeys: true, showKeys: false }, true, false],
  ])('show zero small keys in %s', (_name, options, isDungeon, expected) => {
    expect(parts(draw(options, { smallKeys: 0, isDungeon })).includes('smallKeys')).toBe(expected)
  })

  it.each([
    [0, 0, '0000', '00'], [42, 7, '0042', '07'], [999, 99, '0999', '99'], [9999, 100, '9999', '99+'],
  ])('fill %s rupees and %s keys with zeros, but cut nothing', (rupees, smallKeys, rupeeText, keyText) => {
    const padded = draw({ padCounters: true }, { rupees, smallKeys })
    expect(padded.findText(rupeeText, HUD_REGIONS.rupees)).not.toBeNull()
    expect(padded.findText(keyText, HUD_REGIONS.smallKeys)).not.toBeNull()
    const natural = draw({}, { rupees, smallKeys })
    expect(natural.findText(String(rupees), HUD_REGIONS.rupees)).not.toBeNull()
  })
})
