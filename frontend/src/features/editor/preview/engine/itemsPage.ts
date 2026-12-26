import { CONTROLS, SLOTS } from './controls'
import { drawHeart, healthSummary } from './hearts'
import type { HudValues } from './hud'
import { drawHudIcon, drawPaleHudIcon, type HudIconImages } from './hudIcons'
import { type ItemEntry, type ItemMenu, ITEMS_PER_ROW } from './ItemMenu'
import { drawBox, drawCursor, drawKeyCap, keyCapWidth, MENU_BODY } from './menuShapes'
import { drawPixelArt, fill } from './pixelArt'
import { drawText, shortenText, textWidth } from './pixelText'

/** Outer size of a cell. An icon has 16×16 px. */
const CELL = 18
const ICON = 16
const ROWS = 2
const CELLS_PER_PAGE = ITEMS_PER_ROW * ROWS
const STATS_Y = MENU_BODY.y
const SLOTS_Y = MENU_BODY.y + 13
const SLOT = { width: 73, height: 20, step: 77 }
const GRID = { x: MENU_BODY.x + 3, y: MENU_BODY.y + 37 }
const NAME_Y = MENU_BODY.y + MENU_BODY.height - 7

export function drawItemsPage(ctx: CanvasRenderingContext2D, menu: ItemMenu, values: HudValues, icons?: HudIconImages): void {
  drawStats(ctx, values, icons)
  drawSlots(ctx, menu)
  drawItems(ctx, menu)
}

/** The exact numbers. The HUD shortens the ones that do not fit. */
function drawStats(ctx: CanvasRenderingContext2D, { health, smallKeys, hasBossKey, rupees }: HudValues, icons?: HudIconImages): void {
  const textY = STATS_Y + 1
  drawHeart(ctx, health.currentHalfHearts, MENU_BODY.x, STATS_Y, icons)
  drawText(ctx, healthSummary(health), MENU_BODY.x + 9, textY)
  drawHudIcon(ctx, 'smallKey', 76, STATS_Y, icons)
  drawText(ctx, String(smallKeys), 85, textY)
  const drawBossKey = hasBossKey ? drawHudIcon : drawPaleHudIcon
  drawBossKey(ctx, 'bossKey', 117, STATS_Y, icons)
  drawHudIcon(ctx, 'rupee', 128, STATS_Y, icons)
  drawText(ctx, String(rupees), MENU_BODY.x + MENU_BODY.width, textY, 'ink', 'right')
}

/** Each slot has its number on the left and the button that uses it on the right. Demo items cannot be used. */
function drawSlots(ctx: CanvasRenderingContext2D, { slots, isDemo }: ItemMenu): void {
  for (const slot of SLOTS) {
    const x = MENU_BODY.x + slot * SLOT.step
    const item = slots[slot]
    const button = CONTROLS.useSlot[slot]
    const buttonX = x + SLOT.width - keyCapWidth(ctx, button) - 3
    drawBox(ctx, x, SLOTS_Y, SLOT.width, SLOT.height, item ? 'light' : 'paper', item ? 'ink' : 'shade')
    drawText(ctx, CONTROLS.assignSlot[slot], x + 3, SLOTS_Y + 8)
    if (!isDemo) drawKeyCap(ctx, button, buttonX, SLOTS_Y + 6)
    if (!item) {
      drawText(ctx, 'Empty', x + 11, SLOTS_Y + 8)
      continue
    }
    drawIcon(ctx, item, x + 9, SLOTS_Y + 2)
    drawText(ctx, shortenText(ctx, item.name, buttonX - x - 29), x + 27, SLOTS_Y + 8)
  }
}

function drawItems(ctx: CanvasRenderingContext2D, { entries, selectedIndex, slots, isDemo }: ItemMenu): void {
  const pageIndex = Math.floor(selectedIndex / CELLS_PER_PAGE)
  const start = pageIndex * CELLS_PER_PAGE
  const cell = (index: number) => ({ x: GRID.x + (index % ITEMS_PER_ROW) * CELL, y: GRID.y + Math.floor(index / ITEMS_PER_ROW) * CELL })

  for (let index = 0; index < CELLS_PER_PAGE; index += 1) {
    const item = entries[start + index]
    const { x, y } = cell(index)
    drawBox(ctx, x, y, CELL, CELL, item ? 'light' : 'paper', 'shade')
    if (!item) continue
    drawIcon(ctx, item, x + 1, y + 1)
    const slot = SLOTS.find((candidate) => slots[candidate]?.id === item.id)
    if (slot !== undefined) drawSlotMark(ctx, CONTROLS.assignSlot[slot], x + CELL, y + CELL)
  }

  const selected = entries[selectedIndex]
  if (!selected) {
    drawText(ctx, 'No items yet', MENU_BODY.x, NAME_Y)
    return
  }
  const { x, y } = cell(selectedIndex - start)
  drawCursor(ctx, x, y, CELL, CELL)

  const pageCount = Math.ceil(entries.length / CELLS_PER_PAGE)
  const note = isDemo ? 'Demo' : pageCount > 1 ? `${pageIndex + 1}/${pageCount}` : ''
  drawText(ctx, note, MENU_BODY.x + MENU_BODY.width, NAME_Y, 'red', 'right')
  drawText(ctx, shortenText(ctx, selected.name, MENU_BODY.width - textWidth(ctx, note) - 6), MENU_BODY.x, NAME_Y)
}

/** The number of the slot, in the lower right corner of the cell. */
function drawSlotMark(ctx: CanvasRenderingContext2D, text: string, right: number, bottom: number): void {
  fill(ctx, 'ink', right - 7, bottom - 8, 6, 7)
  drawText(ctx, text, right - 6, bottom - 7, 'light')
}

/** In the middle of an area of 16×16 px. Larger icons are scaled down. An item without an icon shows its first letter. */
function drawIcon(ctx: CanvasRenderingContext2D, { icon, art, name }: ItemEntry, x: number, y: number): void {
  if (art) {
    drawPixelArt(ctx, art, x + Math.floor((ICON - art[0].length) / 2), y + Math.floor((ICON - art.length) / 2))
    return
  }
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
