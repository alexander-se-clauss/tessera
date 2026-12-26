import { CONTROLS, SLOTS } from './controls'
import { drawHeart, healthSummary } from './hearts'
import type { HudValues } from './hud'
import { BOSS_KEY_ART, RUPEE_ART, SMALL_KEY_ART } from './hudIcons'
import type { ItemEntry, ItemMenu } from './ItemMenu'
import { drawBox, drawCursor, drawKeyCap, keyCapWidth, MENU_BODY } from './menuShapes'
import { drawPixelArt } from './pixelArt'
import { drawText, shortenText } from './pixelText'

/** Outer size of a cell. An icon has 16×16 px. */
const CELL = 18
const ICON = 16
const CELLS_PER_ROW = 8
const STATS_Y = MENU_BODY.y
const SLOTS_Y = MENU_BODY.y + 13
const SLOT = { width: 73, height: 20, step: 77 }
const GRID = { x: MENU_BODY.x + 3, y: MENU_BODY.y + 38 }
const NAME_Y = MENU_BODY.y + MENU_BODY.height - 7

export function drawItemsPage(ctx: CanvasRenderingContext2D, menu: ItemMenu, values: HudValues): void {
  drawStats(ctx, values)
  drawSlots(ctx, menu)
  drawItems(ctx, menu)
}

/** The exact numbers. The HUD shortens the ones that do not fit. */
function drawStats(ctx: CanvasRenderingContext2D, { health, smallKeys, hasBossKey, rupees }: HudValues): void {
  const textY = STATS_Y + 1
  drawHeart(ctx, health.currentHalfHearts, MENU_BODY.x, STATS_Y)
  drawText(ctx, healthSummary(health), MENU_BODY.x + 9, textY)
  drawPixelArt(ctx, SMALL_KEY_ART, 76, STATS_Y)
  drawText(ctx, String(smallKeys), 85, textY)
  drawPixelArt(ctx, BOSS_KEY_ART, 117, STATS_Y, hasBossKey ? undefined : 'shade')
  drawPixelArt(ctx, RUPEE_ART, 128, STATS_Y)
  drawText(ctx, String(rupees), MENU_BODY.x + MENU_BODY.width, textY, 'ink', 'right')
}

/** Each slot has its number on the left and the button that uses it on the right. */
function drawSlots(ctx: CanvasRenderingContext2D, { slots }: ItemMenu): void {
  for (const slot of SLOTS) {
    const x = MENU_BODY.x + slot * SLOT.step
    const item = slots[slot]
    const button = CONTROLS.useSlot[slot]
    const buttonX = x + SLOT.width - keyCapWidth(ctx, button) - 3
    drawBox(ctx, x, SLOTS_Y, SLOT.width, SLOT.height, item ? 'light' : 'paper', item ? 'ink' : 'shade')
    drawText(ctx, CONTROLS.assignSlot[slot], x + 3, SLOTS_Y + 8)
    drawKeyCap(ctx, button, buttonX, SLOTS_Y + 6)
    if (!item) {
      drawText(ctx, 'Empty', x + 11, SLOTS_Y + 8)
      continue
    }
    drawIcon(ctx, item, x + 9, SLOTS_Y + 2)
    drawText(ctx, shortenText(ctx, item.name, buttonX - x - 29), x + 27, SLOTS_Y + 8)
  }
}

function drawItems(ctx: CanvasRenderingContext2D, { entries, selectedIndex }: ItemMenu): void {
  const selected = entries[selectedIndex]
  if (!selected) return
  const start = Math.floor(selectedIndex / CELLS_PER_ROW) * CELLS_PER_ROW
  entries.slice(start, start + CELLS_PER_ROW).forEach((item, index) => {
    const x = GRID.x + index * CELL
    drawBox(ctx, x, GRID.y, CELL, CELL, 'light', 'shade')
    drawIcon(ctx, item, x + 1, GRID.y + 1)
  })
  drawCursor(ctx, GRID.x + (selectedIndex - start) * CELL, GRID.y, CELL, CELL)
  drawText(ctx, shortenText(ctx, selected.name, MENU_BODY.width), MENU_BODY.x, NAME_Y)
}

/** In the middle of an area of 16×16 px. Larger icons are scaled down. An item without an icon shows its first letter. */
function drawIcon(ctx: CanvasRenderingContext2D, { icon, name }: ItemEntry, x: number, y: number): void {
  if (!icon || icon.width === 0 || icon.height === 0) {
    drawText(ctx, name.slice(0, 1), x + ICON / 2, y + 6, 'ink', 'center')
    return
  }
  const scale = Math.min(1, ICON / icon.width, ICON / icon.height)
  const width = Math.max(1, Math.round(icon.width * scale))
  const height = Math.max(1, Math.round(icon.height * scale))
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(icon, 0, 0, icon.width, icon.height, x + Math.floor((ICON - width) / 2), y + Math.floor((ICON - height) / 2), width, height)
}
