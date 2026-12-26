import { DEFAULT_HUD_OPTIONS, type HudOptions } from '../../model/hudSettings'
import type { MapGroup } from '../../model/types'
import { CONTROLS, SLOTS } from './controls'
import { drawHearts, HEART_SIZE } from './hearts'
import { drawHudIcon, type HudIconImages } from './hudIcons'
import { inventoryScopeId } from './inventory'
import { drawItemIcon } from './itemIcon'
import type { ItemEntry } from './ItemMenu'
import { fill } from './pixelArt'
import { drawText } from './pixelText'
import type { Health, PlayerState } from './PlayerState'
import type { LoadedMap } from './types'

/**
 * Fixed places in the 160×16 px of the HUD. They never overlap, whatever the values are.
 * The order is the one of the Zelda games for the Game Boy: items, counters, hearts.
 */
export const HUD_REGIONS = {
  slots: { x: 1, y: 0, width: 46, height: 16 },
  smallKeys: { x: 48, y: 0, width: 21, height: 8 },
  bossKey: { x: 71, y: 0, width: 8, height: 8 },
  rupees: { x: 48, y: 8, width: 30, height: 8 },
  hearts: { x: 80, y: 1, width: 79, height: 14 },
} as const

/** The icon is between two brackets. The button that uses the slot is above the left one. */
const SLOT = { width: 22, height: 16, iconX: 5, step: 24 }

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
  /** The items that the buttons of the slots use. */
  slots: ReadonlyArray<ItemEntry | null>
}

export function hudValues({ health, inventory }: PlayerState, map: LoadedMap, groups: MapGroup[], slots: HudValues['slots']): HudValues {
  const scopeId = inventoryScopeId(map)
  return {
    health,
    rupees: inventory.rupees,
    smallKeys: inventory.smallKeys[scopeId] ?? 0,
    hasBossKey: inventory.bossKeys[scopeId] ?? false,
    isDungeon: groups.some(({ id, type }) => id === map.mapGroupId && type === 'dungeon'),
    slots,
  }
}

/** The only way to draw the HUD, for the game and for the sample in the editor. */
export function drawHud(ctx: CanvasRenderingContext2D, values: HudValues, icons?: HudIconImages, options: HudOptions = DEFAULT_HUD_OPTIONS): void {
  fill(ctx, 'paper', 0, 0, 160, 16)
  const text = (value: number, digits: number) => String(value).padStart(options.padCounters ? digits : 0, '0')

  if (options.showHealth) drawHealth(ctx, values.health, icons)
  drawSlots(ctx, values.slots)

  // Without a key, the number only matters where the player looks for keys.
  if (options.showKeys && (values.smallKeys > 0 || values.isDungeon || options.alwaysShowSmallKeys)) {
    const { x, y } = HUD_REGIONS.smallKeys
    drawHudIcon(ctx, 'smallKey', x, y, icons)
    drawText(ctx, values.smallKeys > MAX_SHOWN_KEYS ? `${MAX_SHOWN_KEYS}+` : text(values.smallKeys, PADDED_DIGITS.smallKeys), x + 8, y + DIGITS_Y)
  }
  if (options.showKeys && values.hasBossKey) drawHudIcon(ctx, 'bossKey', HUD_REGIONS.bossKey.x, HUD_REGIONS.bossKey.y, icons)

  if (options.showRupees) {
    const { x, y, width } = HUD_REGIONS.rupees
    drawHudIcon(ctx, 'rupee', x, y, icons)
    drawText(ctx, text(values.rupees, PADDED_DIGITS.rupees), x + width, y + DIGITS_Y, 'ink', 'right')
  }
}

function drawHealth(ctx: CanvasRenderingContext2D, health: Health, icons?: HudIconImages): void {
  const { x, y } = HUD_REGIONS.hearts
  drawHearts(ctx, health, { x, y, stepX: 8, stepY: HEART_SIZE }, icons)
}

function drawSlots(ctx: CanvasRenderingContext2D, slots: HudValues['slots']): void {
  const { x: left, y } = HUD_REGIONS.slots
  for (const slot of SLOTS) {
    const x = left + slot * SLOT.step
    const item = slots[slot]
    drawText(ctx, CONTROLS.useSlot[slot], x, y + DIGITS_Y)
    drawSlotBrackets(ctx, x, y)
    if (item) drawItemIcon(ctx, item, x + SLOT.iconX, y)
  }
}

/** They are always there, so an empty slot can be seen, too. Paler than the letter, so that it stays readable. */
function drawSlotBrackets(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const right = x + SLOT.width - 1
  const bottom = y + SLOT.height - 1
  // Below the letter.
  fill(ctx, 'shade', x, y + 7, 1, SLOT.height - 7)
  fill(ctx, 'shade', x, bottom, 3, 1)
  fill(ctx, 'shade', right, y, 1, SLOT.height)
  fill(ctx, 'shade', right - 2, y, 3, 1)
  fill(ctx, 'shade', right - 2, bottom, 3, 1)
}
