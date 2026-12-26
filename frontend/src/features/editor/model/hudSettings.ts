import type { Item } from './equipment'

/** One frame of a sprite of the project, as for the items. */
export type HudIcon = NonNullable<Item['icon']>

export type HudIconName = 'fullHeart' | 'halfHeart' | 'emptyHeart' | 'rupee' | 'smallKey' | 'bossKey'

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
