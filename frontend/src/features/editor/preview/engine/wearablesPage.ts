import { drawBox, drawCursor, MENU_BODY } from './menuShapes'
import { drawPixelArt } from './pixelArt'
import { drawText } from './pixelText'
import { CHECK_ART, LOCK_ART } from './wearableArt'
import type { WearablesMenu } from './WearablesMenu'

const CELL = 26
const FIRST_CELL_X = MENU_BODY.x + 42
const CELL_STEP = 34
const FIRST_ROW_Y = MENU_BODY.y + 4
const ROW_STEP = 35
const NAME_Y = MENU_BODY.y + MENU_BODY.height - 7

export function drawWearablesPage(ctx: CanvasRenderingContext2D, { rows, worn, cursor, selected }: WearablesMenu): void {
  rows.forEach(({ title, options }, rowIndex) => {
    const y = FIRST_ROW_Y + rowIndex * ROW_STEP
    drawText(ctx, title, MENU_BODY.x, y + 10)
    options.forEach(({ art, isLocked = false }, column) => {
      const x = FIRST_CELL_X + column * CELL_STEP
      drawBox(ctx, x, y, CELL, CELL, isLocked ? 'paper' : 'light', worn[rowIndex] === column ? 'ink' : 'shade')
      drawPixelArt(ctx, art, x + 7, y + 5, isLocked ? 'shade' : undefined)
      // The cursor is around the cell, so both marks stay visible under it.
      if (worn[rowIndex] === column) drawPixelArt(ctx, CHECK_ART, x + CELL - 10, y + CELL - 9)
      if (isLocked) drawPixelArt(ctx, LOCK_ART, x + CELL - 9, y + CELL - 10)
    })
  })
  drawCursor(ctx, FIRST_CELL_X + cursor.column * CELL_STEP, FIRST_ROW_Y + cursor.row * ROW_STEP, CELL, CELL)

  const state = selected.isLocked ? ' - locked' : worn[cursor.row] === cursor.column ? ' - worn' : ''
  drawText(ctx, `${selected.name}${state}`, MENU_BODY.x, NAME_Y)
  drawText(ctx, 'Demo', MENU_BODY.x + MENU_BODY.width, NAME_Y, 'red', 'right')
}
