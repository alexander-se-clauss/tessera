import type { Item } from './equipment'

/** One frame of a sprite of the project, as for the items. */
export type HudIcon = NonNullable<Item['icon']>

export const HUD_ICON_NAMES = ['fullHeart', 'halfHeart', 'emptyHeart', 'rupee', 'smallKey', 'bossKey'] as const
export type HudIconName = (typeof HUD_ICON_NAMES)[number]

/** How a project changes the HUD. Everything that is missing or null is as built in. */
export type HudSettings = {
  icons?: Partial<Record<HudIconName, HudIcon | null>> | null
  showHealth?: boolean | null
  showRupees?: boolean | null
  /** Small keys and the boss key. */
  showKeys?: boolean | null
  /** Shows zero small keys everywhere, not only in dungeons. */
  alwaysShowSmallKeys?: boolean | null
  /** Fills the numbers with zeros, so that they always have the same width. */
  padCounters?: boolean | null
}

/** Null restores the drawn icon. */
export function withHudIcon(settings: HudSettings, name: HudIconName, icon: HudIcon | null): HudSettings {
  return { ...settings, icons: { ...settings.icons, [name]: icon } }
}

/** Only what differs from the built-in HUD, or null if nothing does. */
export function customHudSettings({ icons, ...options }: HudSettings): HudSettings | null {
  const customIcons = withoutMissing(icons ?? {})
  const custom: HudSettings = { ...withoutMissing(options), ...(Object.keys(customIcons).length > 0 && { icons: customIcons }) }
  return Object.keys(custom).length > 0 ? custom : null
}

function withoutMissing<Values extends object>(values: Values): Partial<Values> {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value != null)) as Partial<Values>
}
