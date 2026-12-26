import type { HudIconName } from '../../model/hudSettings'
import { drawPixelArt, type PixelArt } from './pixelArt'

const SMALL_KEY_ART: PixelArt = [
  '..ooo..',
  '.oyyyo.',
  '.oyoyo.',
  '.oyyao.',
  '..oyo..',
  '..oyoo.',
  '..oyao.',
  '..oooo.',
]

/** With a crown and red eyes, so that nobody takes it for a small key. */
const BOSS_KEY_ART: PixelArt = [
  'oo.o.oo',
  'oyoyoyo',
  'orryrro',
  'oyyyyao',
  '.oyyao.',
  '..oyoo.',
  '..oyao.',
  '..oooo.',
]

const RUPEE_ART: PixelArt = [
  '..oo..',
  '.oggo.',
  'oglggo',
  'oglggo',
  'oglggo',
  'oglggo',
  '.oggo.',
  '..oo..',
]

const FULL_HEART_ART: PixelArt = [
  '.oo.oo.',
  'owrorro',
  'orrrrro',
  'orrrrdo',
  '.orrdo.',
  '..odo..',
  '...o...',
]

const HALF_HEART_ART: PixelArt = [
  '.oo.oo.',
  'owrosso',
  'orrrsso',
  'orrrsso',
  '.orrso.',
  '..odo..',
  '...o...',
]

const EMPTY_HEART_ART: PixelArt = [
  '.oo.oo.',
  'ossosso',
  'ossssso',
  'ossssso',
  '.ossso.',
  '..oso..',
  '...o...',
]

/** The size is what a custom icon can use. The drawn one can be narrower. */
export const HUD_ICONS: Record<HudIconName, { art: PixelArt; width: number; height: number }> = {
  fullHeart: { art: FULL_HEART_ART, width: 7, height: 7 },
  halfHeart: { art: HALF_HEART_ART, width: 7, height: 7 },
  emptyHeart: { art: EMPTY_HEART_ART, width: 7, height: 7 },
  rupee: { art: RUPEE_ART, width: 8, height: 8 },
  smallKey: { art: SMALL_KEY_ART, width: 8, height: 8 },
  bossKey: { art: BOSS_KEY_ART, width: 8, height: 8 },
}

/** Custom icons, already in the size of `HUD_ICONS`. The other ones are drawn. */
export type HudIconImages = Partial<Record<HudIconName, HTMLCanvasElement>>

export function drawHudIcon(ctx: CanvasRenderingContext2D, name: HudIconName, x: number, y: number, icons: HudIconImages = {}): void {
  const image = icons[name]
  if (image) ctx.drawImage(image, x, y)
  else drawPixelArt(ctx, HUD_ICONS[name].art, x, y)
}

/** For something that the player does not have. */
export function drawPaleHudIcon(ctx: CanvasRenderingContext2D, name: HudIconName, x: number, y: number, icons: HudIconImages = {}): void {
  const image = icons[name]
  if (!image) return drawPixelArt(ctx, HUD_ICONS[name].art, x, y, 'shade')
  ctx.globalAlpha = 0.3
  ctx.drawImage(image, x, y)
  ctx.globalAlpha = 1
}
