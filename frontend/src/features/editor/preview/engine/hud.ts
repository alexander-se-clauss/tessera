import { DEFAULT_HUD_OPTIONS, type HudOptions } from '../../model/hudSettings'
import type { MapGroup } from '../../model/types'
import { drawHearts, HEART_SIZE, healthSummary, heartRows, heartsAreSummarized } from './hearts'
import { drawHudIcon, type HudIconImages } from './hudIcons'
import { inventoryScopeId } from './inventory'
import { fill } from './pixelArt'
import { drawText } from './pixelText'
import type { Health, PlayerState } from './PlayerState'
import type { LoadedMap } from './types'

/** Fixed places in the 160×16 px of the HUD. They never overlap, whatever the values are. */
export const HUD_REGIONS = {
  hearts: { x: 2, y: 1, width: 66, height: 14 },
  smallKeys: { x: 72, y: 4, width: 23, height: 8 },
  bossKey: { x: 102, y: 4, width: 8, height: 8 },
  rupees: { x: 130, y: 4, width: 28, height: 8 },
} as const

const MAX_SHOWN_KEYS = 99
/** With the option `padCounters`. Longer numbers stay complete. */
const PADDED_DIGITS = { smallKeys: 2, rupees: 4 }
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

/** The only way to draw the HUD, for the game and for the sample in the editor. */
export function drawHud(ctx: CanvasRenderingContext2D, values: HudValues, icons?: HudIconImages, options: HudOptions = DEFAULT_HUD_OPTIONS): void {
  fill(ctx, 'paper', 0, 0, 160, 16)
  const text = (value: number, digits: number) => String(value).padStart(options.padCounters ? digits : 0, '0')

  if (options.showHealth) drawHealth(ctx, values.health, icons)

  // Without a key, the number only matters where the player looks for keys.
  if (options.showKeys && (values.smallKeys > 0 || values.isDungeon || options.alwaysShowSmallKeys)) {
    const { x, y } = HUD_REGIONS.smallKeys
    drawHudIcon(ctx, 'smallKey', x, y, icons)
    drawText(ctx, values.smallKeys > MAX_SHOWN_KEYS ? `${MAX_SHOWN_KEYS}+` : text(values.smallKeys, PADDED_DIGITS.smallKeys), x + 9, y + DIGITS_Y)
  }
  if (options.showKeys && values.hasBossKey) drawHudIcon(ctx, 'bossKey', HUD_REGIONS.bossKey.x, HUD_REGIONS.bossKey.y, icons)

  if (options.showRupees) {
    const { x, y, width } = HUD_REGIONS.rupees
    drawHudIcon(ctx, 'rupee', x, y, icons)
    drawText(ctx, text(values.rupees, PADDED_DIGITS.rupees), x + width, y + DIGITS_Y, 'ink', 'right')
  }
}

function drawHealth(ctx: CanvasRenderingContext2D, health: Health, icons?: HudIconImages): void {
  const { x, y: top, height } = HUD_REGIONS.hearts
  // A single row is on the same height as the counters.
  const y = heartRows(health) > 1 ? top : top + Math.floor((height - HEART_SIZE) / 2)
  drawHearts(ctx, health, { x, y, stepX: 8, stepY: HEART_SIZE }, icons)
  if (heartsAreSummarized(health)) drawText(ctx, healthSummary(health), x + 9, y + 1)
}
