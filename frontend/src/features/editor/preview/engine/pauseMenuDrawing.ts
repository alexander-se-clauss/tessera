import { CONTROLS } from './controls'
import type { HudValues } from './hud'
import type { HudIconImages } from './hudIcons'
import { drawItemsPage } from './itemsPage'
import type { MapOverview } from './mapOverview'
import { drawMapPage } from './mapPage'
import { drawBox, drawKeyCap, KEY_CAP_HEIGHT, keyCapWidth, MENU_BODY } from './menuShapes'
import { MENU_PAGES, type MenuPage, type PauseMenu } from './PauseMenu'
import { fill } from './pixelArt'
import { drawText, textWidth } from './pixelText'
import { drawWearablesPage } from './wearablesPage'

/** The menu covers the playfield, but not the HUD. */
const PANEL = { x: 0, y: 16, width: 160, height: 128 }
const TABS = { y: 19, height: 11, left: 18, gap: 4 }
const HINTS_Y = 120

const TITLES: Record<MenuPage, string> = { items: 'Items', wearables: 'Wearables', map: 'Map' }

type Hint = { keys: readonly string[]; label: string }

const MOVE: Hint = { keys: [Object.values(CONTROLS.move).join('')], label: 'Move' }
const HINTS: Record<MenuPage, Hint[]> = {
  items: [MOVE, { keys: CONTROLS.assignSlot, label: 'Equip' }],
  wearables: [MOVE, { keys: [CONTROLS.confirm], label: 'Wear' }],
  map: [],
}

export function drawPauseMenu(ctx: CanvasRenderingContext2D, menu: PauseMenu, values: HudValues, overview: MapOverview, icons?: HudIconImages): void {
  drawBox(ctx, PANEL.x, PANEL.y, PANEL.width, PANEL.height, 'paper')
  drawTabs(ctx, menu.page)
  if (menu.page === 'items') drawItemsPage(ctx, menu.items, values, icons)
  if (menu.page === 'wearables') drawWearablesPage(ctx, menu.wearables)
  if (menu.page === 'map') drawMapPage(ctx, overview)

  fill(ctx, 'shade', MENU_BODY.x, HINTS_Y - 3, MENU_BODY.width, 1)
  drawHints(ctx, HINTS[menu.page], HINTS_Y)
  drawHints(ctx, [{ keys: [CONTROLS.menu], label: 'Close' }], HINTS_Y + KEY_CAP_HEIGHT + 2)
}

function drawTabs(ctx: CanvasRenderingContext2D, active: MenuPage): void {
  drawKeyCap(ctx, CONTROLS.menuPage.previous, MENU_BODY.x, TABS.y + 1)
  const next = CONTROLS.menuPage.next
  drawKeyCap(ctx, next, MENU_BODY.x + MENU_BODY.width - keyCapWidth(ctx, next), TABS.y + 1)

  const padding = 5
  let x = TABS.left
  for (const page of MENU_PAGES) {
    const width = textWidth(ctx, TITLES[page]) + 2 * padding
    if (page === active) fill(ctx, 'ink', x, TABS.y, width, TABS.height)
    drawText(ctx, TITLES[page], x + padding, TABS.y + 3, page === active ? 'light' : 'ink')
    x += width + TABS.gap
  }
}

function drawHints(ctx: CanvasRenderingContext2D, hints: Hint[], y: number): void {
  let x = MENU_BODY.x
  for (const { keys, label } of hints) {
    for (const key of keys) {
      drawKeyCap(ctx, key, x, y)
      x += keyCapWidth(ctx, key) + 2
    }
    drawText(ctx, label, x + 1, y + 2)
    x += textWidth(ctx, label) + 8
  }
}
