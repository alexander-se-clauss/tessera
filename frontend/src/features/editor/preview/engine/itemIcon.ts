import type { ItemEntry } from './ItemMenu'
import { drawPixelArt } from './pixelArt'
import { drawText } from './pixelText'

export const ITEM_ICON_SIZE = 16

/** In the middle of an area of 16×16 px. Larger icons are scaled down. An item without an icon shows its first letter. */
export function drawItemIcon(ctx: CanvasRenderingContext2D, { icon, art, name }: ItemEntry, x: number, y: number): void {
  const center = (size: number) => Math.floor((ITEM_ICON_SIZE - size) / 2)
  if (art) {
    drawPixelArt(ctx, art, x + center(art[0].length), y + center(art.length))
    return
  }
  if (!icon || icon.width === 0 || icon.height === 0) {
    drawText(ctx, name.slice(0, 1), x + ITEM_ICON_SIZE / 2, y + 6, 'ink', 'center')
    return
  }
  const scale = Math.min(1, ITEM_ICON_SIZE / icon.width, ITEM_ICON_SIZE / icon.height)
  const width = Math.max(1, Math.round(icon.width * scale))
  const height = Math.max(1, Math.round(icon.height * scale))
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(icon, 0, 0, icon.width, icon.height, x + center(width), y + center(height), width, height)
}
