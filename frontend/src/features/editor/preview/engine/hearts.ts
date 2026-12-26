import type { HudIconName } from '../../model/hudSettings'
import { drawHudIcon, type HudIconImages } from './hudIcons'
import { type Health, MAX_HALF_HEARTS } from './PlayerState'

const HEARTS_PER_ROW = 10
export const HEART_SIZE = 7

type HeartLayout = { x: number; y: number; stepX: number; stepY: number }

function heartCount({ maxHalfHearts }: Health): number {
  return Math.ceil(Math.min(maxHalfHearts, MAX_HALF_HEARTS) / 2)
}

export function heartRows(health: Health): number {
  return Math.ceil(heartCount(health) / HEARTS_PER_ROW)
}

function heartIcon(halfHearts: number): HudIconName {
  return halfHearts >= 2 ? 'fullHeart' : halfHearts >= 1 ? 'halfHeart' : 'emptyHeart'
}

export function drawHearts(ctx: CanvasRenderingContext2D, health: Health, { x, y, stepX, stepY }: HeartLayout, icons?: HudIconImages): void {
  for (let i = 0; i < heartCount(health); i += 1) {
    drawHeart(ctx, health.currentHalfHearts - i * 2, x + (i % HEARTS_PER_ROW) * stepX, y + Math.floor(i / HEARTS_PER_ROW) * stepY, icons)
  }
}

/** One heart that is full, half full or empty. More than two halves are a full heart. */
export function drawHeart(ctx: CanvasRenderingContext2D, halfHearts: number, x: number, y: number, icons?: HudIconImages): void {
  drawHudIcon(ctx, heartIcon(halfHearts), x, y, icons)
}

/** For example "16.5/17". */
export function healthSummary({ currentHalfHearts, maxHalfHearts }: Health): string {
  return `${currentHalfHearts / 2}/${maxHalfHearts / 2}`
}
