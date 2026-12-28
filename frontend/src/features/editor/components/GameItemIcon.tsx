import QuestItemIcon from '@mui/icons-material/Inventory2Outlined'
import { type GAMEPLAY_ITEM_OPTIONS, itemKind, type ItemRef } from '../model/gameplayItems'
import type { HudIconName } from '../model/hudSettings'
import { COMPASS_ART, DUNGEON_MAP_ART } from '../preview/engine/mapPage'
import type { PixelArt } from '../preview/engine/pixelArt'
import { ItemIcon } from './configure-player/ItemIcon'
import { HudIcon, PixelArtIcon } from './HudIcon'
import { IconLabel } from './IconLabel'
import type { ProjectItems } from './ItemIdField'

const HUD_ICON_OF: Partial<Record<string, HudIconName>> = {
  // A container is a place for one more heart, so it differs from a heart that heals.
  rupee: 'rupee', heart: 'fullHeart', heart_container: 'emptyHeart', small_key: 'smallKey', boss_key: 'bossKey',
}
const ART_OF: Partial<Record<string, PixelArt>> = { map: DUNGEON_MAP_ART, compass: COMPASS_ART }
const NO_ITEMS: ProjectItems = { items: [], sprites: [] }

type GameItemIconProps = {
  item: ItemRef
  /** Only needed if the item can be one of the project. */
  projectItems?: ProjectItems
  size?: number
}

/** What an item looks like in the game, or a symbol for its type. Shows nothing for an unknown type. */
export function GameItemIcon({ item, projectItems: { items, sprites } = NO_ITEMS, size = 24 }: GameItemIconProps) {
  const kind = itemKind(item, items)
  const hudIcon = HUD_ICON_OF[kind]
  const art = ART_OF[kind]
  if (hudIcon) return <HudIcon name={hudIcon} size={size} />
  if (art) return <PixelArtIcon art={art} size={size} />
  if (kind === 'equipment') return <ItemIcon item={items.find(({ id }) => id === item.itemId) ?? { icon: null }} sprites={sprites} size={size} />
  return kind === 'custom' ? <QuestItemIcon /> : null
}

/** An entry of `GAMEPLAY_ITEM_OPTIONS`. */
export function ItemTypeLabel({ option }: { option: (typeof GAMEPLAY_ITEM_OPTIONS)[number] }) {
  return <IconLabel icon={<GameItemIcon item={{ itemType: option.value }} />}>{option.label}</IconLabel>
}
