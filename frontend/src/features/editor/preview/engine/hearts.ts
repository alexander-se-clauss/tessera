import { drawPixelArt, type PixelArt } from './pixelArt'
import type { Health } from './PlayerState'

const HEARTS_PER_ROW = 8
/** Two rows. The panels have no space for more. */
const MAX_DRAWN_HEARTS = 16
export const HEART_SIZE = 7

export type HeartFill = 'empty' | 'half' | 'full'

export const HEART_ART: Record<HeartFill, PixelArt> = {
  full: [
    '.oo.oo.',
    'owrorro',
    'orrrrro',
    'orrrrdo',
    '.orrdo.',
    '..odo..',
    '...o...',
  ],
  half: [
    '.oo.oo.',
    'owrosso',
    'orrrsso',
    'orrrsso',
    '.orrso.',
    '..odo..',
    '...o...',
  ],
  empty: [
    '.oo.oo.',
    'ossosso',
    'ossssso',
    'ossssso',
    '.ossso.',
    '..oso..',
    '...o...',
  ],
}

type HeartLayout = { x: number; y: number; stepX: number; stepY: number }

/** Whether only one heart is drawn, because there are too many. The panel then has to show the number. */
export function heartsAreSummarized(health: Health): boolean {
  return Math.ceil(health.maxHalfHearts / 2) > MAX_DRAWN_HEARTS
}

export function heartRows(health: Health): number {
  return heartsAreSummarized(health) ? 1 : Math.ceil(health.maxHalfHearts / 2 / HEARTS_PER_ROW)
}

function heartFill(halfHearts: number): HeartFill {
  return halfHearts >= 2 ? 'full' : halfHearts >= 1 ? 'half' : 'empty'
}

export function drawHearts(ctx: CanvasRenderingContext2D, health: Health, { x, y, stepX, stepY }: HeartLayout): void {
  const count = heartsAreSummarized(health) ? 1 : Math.ceil(health.maxHalfHearts / 2)
  for (let i = 0; i < count; i += 1) {
    drawHeart(ctx, health.currentHalfHearts - i * 2, x + (i % HEARTS_PER_ROW) * stepX, y + Math.floor(i / HEARTS_PER_ROW) * stepY)
  }
}

/** One heart that is full, half full or empty. More than two halves are a full heart. */
export function drawHeart(ctx: CanvasRenderingContext2D, halfHearts: number, x: number, y: number): void {
  drawPixelArt(ctx, HEART_ART[heartFill(halfHearts)], x, y)
}

/** For example "16.5/17". Without decimals and with "K" if it would get too long. */
export function healthSummary({ currentHalfHearts, maxHalfHearts }: Health): string {
  return `${heartCount(currentHalfHearts)}/${heartCount(maxHalfHearts)}`
}

function heartCount(halfHearts: number): string {
  const hearts = halfHearts / 2
  return hearts < 10_000 ? String(hearts) : `${Math.floor(hearts / 1000)}K`
}
