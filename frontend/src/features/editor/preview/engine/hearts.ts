import type { Health } from './PlayerState'

const HEARTS_PER_ROW = 8
/** Two rows. The panels have no space for more. */
const MAX_DRAWN_HEARTS = 16

type HeartLayout = { x: number; y: number; size: number; stepX: number; stepY: number }

/** Whether only one heart is drawn, because there are too many. The panel then has to show the number. */
export function heartsAreSummarized(health: Health): boolean {
  return Math.ceil(health.maxHalfHearts / 2) > MAX_DRAWN_HEARTS
}

export function drawHearts(ctx: CanvasRenderingContext2D, health: Health, { x, y, size, stepX, stepY }: HeartLayout): void {
  const count = heartsAreSummarized(health) ? 1 : Math.ceil(health.maxHalfHearts / 2)
  for (let i = 0; i < count; i += 1) {
    const filledHalves = Math.max(0, Math.min(2, health.currentHalfHearts - i * 2))
    drawHeart(ctx, x + (i % HEARTS_PER_ROW) * stepX, y + Math.floor(i / HEARTS_PER_ROW) * stepY, size, filledHalves)
  }
}

function drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, filledHalves: number): void {
  ctx.fillStyle = '#26313f'
  ctx.fillRect(x, y, size, size)
  if (filledHalves >= 1) {
    ctx.fillStyle = '#d94b4b'
    ctx.fillRect(x, y, Math.ceil(size / 2), size)
  }
  if (filledHalves >= 2) {
    ctx.fillStyle = '#d94b4b'
    ctx.fillRect(x + Math.ceil(size / 2), y, Math.floor(size / 2), size)
  }
}
