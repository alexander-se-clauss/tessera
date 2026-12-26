import { describe, expect, it } from 'vitest'
import type { HudValues } from '../hud'
import type { HudIconImages } from '../hudIcons'
import { ItemMenu } from '../ItemMenu'
import { mapOverview } from '../mapOverview'
import { MENU_PAGES, type MenuPage, PauseMenu } from '../PauseMenu'
import { drawPauseMenu } from '../pauseMenuDrawing'
import { PIXEL_COLORS } from '../pixelArt'
import { PlayerState } from '../PlayerState'
import { pixelCanvas } from './harness/pixelCanvas'

const VALUES: HudValues = { health: { currentHalfHearts: 5, maxHalfHearts: 6 }, rupees: 9999, smallKeys: 5000, hasBossKey: true, isDungeon: true, slots: [null, null] }

const NOWHERE = mapOverview({ id: 1, name: 'Village', mapGroupId: null, gridCol: null, gridRow: null }, [], [], new PlayerState())

const icon = (width: number, height = width) => ({ width, height }) as HTMLCanvasElement

function draw({ page = 'items', items = {}, values = VALUES, icons }: { page?: MenuPage; items?: Record<string, string>; values?: HudValues; icons?: HudIconImages } = {}, slots: [string | null, string | null] = [null, null]) {
  const state = new PlayerState()
  state.inventory.ownedItems = new Set(Object.keys(items))
  state.inventory.equipment = slots
  const definitions = Object.entries(items).map(([id, name]) => ({ id, name, icon: null, actionSetId: null }))
  const menu = new PauseMenu(new ItemMenu(state, definitions, new Map([['sword', icon(16)], ['flag', icon(64, 32)]])))
  menu.press(['backspace'])
  menu.page = page
  const canvas = pixelCanvas()
  drawPauseMenu(canvas.ctx, menu, values, NOWHERE, icons)
  return { ...canvas, menu, shows: (text: string) => canvas.findText(text) !== null }
}

describe.each(MENU_PAGES)('the page "%s"', (page) => {
  it('leaves the HUD visible and shows all titles, with the active one highlighted', () => {
    const { at, bounds, findText } = draw({ page })
    expect(bounds((color, _x, y) => color !== '' && y < 16)).toBeNull()
    for (const [name, title] of [['items', 'ITEMS'], ['wearables', 'WEARABLES'], ['map', 'MAP']]) {
      const { x, y } = findText(title)!
      expect(at(x - 2, y)).toBe(name === page ? PIXEL_COLORS.ink : PIXEL_COLORS.paper)
    }
  })

  it('shows the keys that change the page and close the menu', () => {
    const { shows } = draw({ page })
    for (const text of ['Q', 'E', 'BACKSPACE', 'CLOSE']) expect(shows(text), text).toBe(true)
  })
})

describe('the items', () => {
  it('show the exact numbers of the player', () => {
    const { shows } = draw()
    for (const text of ['2.5/3', '5000', '9999']) expect(shows(text), text).toBe(true)
  })

  it('show whether the player has the boss key', () => {
    const golden = (hasBossKey: boolean) => draw({ values: { ...VALUES, hasBossKey } }).count('yellow')
    expect(golden(true)).toBeGreaterThan(golden(false))
  })

  it('use the custom icons of the HUD, with a pale boss key if the player has none', () => {
    const icons = { halfHeart: icon(7), rupee: icon(8), bossKey: icon(8) }
    const used = (hasBossKey: boolean) => draw({ icons, values: { ...VALUES, health: { currentHalfHearts: 1, maxHalfHearts: 6 }, hasBossKey } })
      .images.map(({ image, alpha = 1 }) => [Object.entries(icons).find(([, custom]) => custom === image)?.[0], alpha])
    expect(used(true)).toEqual([['halfHeart', 1], ['bossKey', 1], ['rupee', 1]])
    expect(used(false)).toEqual([['halfHeart', 1], ['bossKey', 0.3], ['rupee', 1]])
  })

  it('show the keys of the page, and both slots with their number and button', () => {
    const { shows } = draw({ items: { a: 'Bow' } }, ['a', null])
    for (const text of ['WASD', 'MOVE', '1', '2', 'EQUIP', 'J', 'L', 'BOW', 'EMPTY']) expect(shows(text), text).toBe(true)
  })

  it('shorten names that are longer than their place', () => {
    const { shows, bounds } = draw({ items: { a: 'golden_master_sword' } }, ['a', null])
    expect([shows('GOLDEN_MASTER_SWORD'), shows('GOLDE…')]).toEqual([true, true])
    // Nothing is on the frame of the menu.
    expect(bounds((color, x, y) => color !== PIXEL_COLORS.ink && y >= 16 && (x === 0 || x === 159 || y === 16 || y === 143))).toBeNull()
  })

  it('show the page of the grid with the selected item, and its name', () => {
    const items = Object.fromEntries(Array.from({ length: 17 }, (_, index) => [`i${index}`, `Item ${index}`]))
    const { ctx, menu, findText } = draw({ items })
    expect([findText('ITEM 0'), findText('1/2')]).not.toContain(null)
    menu.press(['a'])
    drawPauseMenu(ctx, menu, VALUES, NOWHERE)
    expect([findText('ITEM 16'), findText('2/2')]).not.toContain(null)
  })

  it('mark the items that are in a slot', () => {
    const marks = (slots: [string | null, string | null]) => draw({ items: { a: 'Bow', b: 'Rope' } }, slots).count('ink', { x: 8, y: 70, width: 36, height: 18 })
    expect(marks(['a', null])).toBeGreaterThan(marks([null, null]))
    expect(marks(['a', 'b'])).toBeGreaterThan(marks(['a', null]))
  })

  it('say that there are none, or that they are only a demo', () => {
    const page = (definedItems: number) => {
      const items = Array.from({ length: definedItems }, (_, index) => ({ id: `${index}`, name: 'Bow', icon: null, actionSetId: null }))
      const canvas = pixelCanvas()
      const menu = new PauseMenu(new ItemMenu(new PlayerState(), items))
      drawPauseMenu(canvas.ctx, menu, VALUES, NOWHERE)
      return ['NO ITEMS YET', 'DEMO', 'BOW', 'J', 'L'].filter((text) => canvas.findText(text))
    }
    expect([page(1), page(0)]).toEqual([['NO ITEMS YET', 'J', 'L'], ['DEMO', 'BOW']])
  })

  it('draw icons in a cell of 16×16 px, and scale down larger ones without distortion', () => {
    const { images } = draw({ items: { sword: 'Sword', flag: 'Flag' } })
    const [sword, flag] = images
    expect([sword.width, sword.height, flag.width, flag.height]).toEqual([16, 16, 16, 8])
    expect([flag.x - sword.x, flag.y - sword.y]).toEqual([18, 4])
  })
})
