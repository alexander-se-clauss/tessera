import { fill, type PixelColor } from './pixelArt'
import { drawText, textWidth } from './pixelText'

/** What a page of the pause menu can draw on. */
export const MENU_BODY = { x: 5, y: 33, width: 150, height: 83 }
export const KEY_CAP_HEIGHT = 9

export function keyCapWidth(ctx: CanvasRenderingContext2D, key: string): number {
  return textWidth(ctx, key) + 6
}

/** A key of the keyboard. */
export function drawKeyCap(ctx: CanvasRenderingContext2D, key: string, x: number, y: number): void {
  drawBox(ctx, x, y, keyCapWidth(ctx, key), KEY_CAP_HEIGHT, 'light')
  drawText(ctx, key, x + 3, y + 2)
}

/** A filled box with a dark outline of one pixel. */
export function drawBox(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, color: PixelColor, outline: PixelColor = 'ink'): void {
  fill(ctx, outline, x, y, width, height)
  fill(ctx, color, x + 1, y + 1, width - 2, height - 2)
}

/** Red corners around a cell. They are outside of the cell and show where the keys act. */
export function drawCursor(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number): void {
  const length = 5
  for (const left of [x - 1, x + width - length + 1]) {
    fill(ctx, 'red', left, y - 1, length, 1)
    fill(ctx, 'red', left, y + height, length, 1)
  }
  for (const column of [x - 1, x + width]) {
    fill(ctx, 'red', column, y - 1, 1, length)
    fill(ctx, 'red', column, y + height - length + 1, 1, length)
  }
}
