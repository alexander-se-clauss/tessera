import type { MapGroup } from '../../model/types'
import { drawHearts, HEART_SIZE, healthSummary, heartRows, heartsAreSummarized } from './hearts'
import { BOSS_KEY_ART, RUPEE_ART, SMALL_KEY_ART } from './hudIcons'
import { inventoryScopeId } from './inventory'
import { drawPixelArt, fill } from './pixelArt'
import { drawText } from './pixelText'
import type { Health, PlayerState } from './PlayerState'
import type { LoadedMap } from './types'

/** Fixed places in the 160×16 px of the HUD. They never overlap, whatever the values are. */
export const HUD_REGIONS = {
  hearts: { x: 2, y: 1, width: 66, height: 14 },
  smallKeys: { x: 72, y: 4, width: 23, height: 8 },
  bossKey: { x: 102, y: 4, width: 7, height: 8 },
  rupees: { x: 130, y: 4, width: 28, height: 8 },
} as const

const MAX_SHOWN_KEYS = 99
/** Digits are next to the middle of their icon, all on the same line. */
const DIGITS_Y = 1

/** Everything that the HUD shows. */
export type HudValues = {
  health: Health
  rupees: number
  /** The keys for the current map or its group. */
  smallKeys: number
  hasBossKey: boolean
  isDungeon: boolean
}

export function hudValues({ health, inventory }: PlayerState, map: LoadedMap, groups: MapGroup[]): HudValues {
  const scopeId = inventoryScopeId(map)
  return {
    health,
    rupees: inventory.rupees,
    smallKeys: inventory.smallKeys[scopeId] ?? 0,
    hasBossKey: inventory.bossKeys[scopeId] ?? false,
    isDungeon: groups.some(({ id, type }) => id === map.mapGroupId && type === 'dungeon'),
  }
}

export function drawHud(ctx: CanvasRenderingContext2D, values: HudValues): void {
  fill(ctx, 'paper', 0, 0, 160, 16)
  drawHealth(ctx, values.health)

  // Without a key, the number only matters where the player looks for keys.
  if (values.smallKeys > 0 || values.isDungeon) {
    const { x, y } = HUD_REGIONS.smallKeys
    drawPixelArt(ctx, SMALL_KEY_ART, x, y)
    drawText(ctx, values.smallKeys > MAX_SHOWN_KEYS ? `${MAX_SHOWN_KEYS}+` : String(values.smallKeys), x + 9, y + DIGITS_Y)
  }
  if (values.hasBossKey) drawPixelArt(ctx, BOSS_KEY_ART, HUD_REGIONS.bossKey.x, HUD_REGIONS.bossKey.y)

  const { x, y, width } = HUD_REGIONS.rupees
  drawPixelArt(ctx, RUPEE_ART, x, y)
  drawText(ctx, String(values.rupees), x + width, y + DIGITS_Y, 'ink', 'right')
}

function drawHealth(ctx: CanvasRenderingContext2D, health: Health): void {
  const { x, y: top, height } = HUD_REGIONS.hearts
  // A single row is on the same height as the counters.
  const y = heartRows(health) > 1 ? top : top + Math.floor((height - HEART_SIZE) / 2)
  drawHearts(ctx, health, { x, y, stepX: 8, stepY: HEART_SIZE })
  if (heartsAreSummarized(health)) drawText(ctx, healthSummary(health), x + 9, y + 1)
}
