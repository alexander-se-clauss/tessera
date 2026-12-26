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

export type HudOptions = {
  showHealth: boolean
  showRupees: boolean
  showKeys: boolean
  alwaysShowSmallKeys: boolean
  padCounters: boolean
}

export const DEFAULT_HUD_OPTIONS: Readonly<HudOptions> = { showHealth: true, showRupees: true, showKeys: true, alwaysShowSmallKeys: false, padCounters: false }
const OPTION_NAMES = Object.keys(DEFAULT_HUD_OPTIONS) as Array<keyof HudOptions>

/** The options with the defaults for everything that is not stored. */
export function hudOptions(settings: HudSettings | null): HudOptions {
  const options = { ...DEFAULT_HUD_OPTIONS }
  for (const name of OPTION_NAMES) options[name] = settings?.[name] ?? options[name]
  return options
}

/** Null restores the drawn icon. */
export function withHudIcon(settings: HudSettings, name: HudIconName, icon: HudIcon | null): HudSettings {
  return { ...settings, icons: { ...settings.icons, [name]: icon } }
}

/** Only what differs from the built-in HUD, or null if nothing does. */
export function customHudSettings(settings: HudSettings): HudSettings | null {
  const options = hudOptions(settings)
  const custom: HudSettings = Object.fromEntries(OPTION_NAMES.filter((name) => options[name] !== DEFAULT_HUD_OPTIONS[name]).map((name) => [name, options[name]]))
  const icons = Object.entries(settings.icons ?? {}).filter(([, icon]) => icon)
  if (icons.length > 0) custom.icons = Object.fromEntries(icons)
  return Object.keys(custom).length > 0 ? custom : null
}
