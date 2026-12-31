import { layoutSlots } from '../../model/groupLayout'
import { tilesetKind } from '../../model/tilesetKind'
import type { EditorTab, ObjectType, Tileset } from '../../model/types'
import { isObjectGroup } from '../../model/utils'

/** The tabs that show the tiles of a tileset. */
export type PaletteTab = Extract<EditorTab, 'background' | 'objects'>

/** The tilesets that can be chosen in a tab, or null for tabs without a tileset selector. */
export function tilesetsForTab(tilesets: Tileset[], tab: EditorTab) {
  if (tab !== 'background' && tab !== 'objects') return null
  const mode = tab === 'objects' ? 'object' : 'background'
  return tilesets.filter((tileset) => tileset.assetType === 'environment' && tilesetKind(tileset) === mode)
}

export function tilesetGroups(tileset: Tileset | null | undefined) {
  return tileset?.groups ?? []
}

export function sortGroups(groups: Tileset['groups'] | null | undefined) {
  return [...(groups ?? [])].sort((left, right) => Number(left.orderIndex ?? 0) - Number(right.orderIndex ?? 0))
}

export function objectTypeTileIndex(objectType: ObjectType | null | undefined) {
  return objectType?.config?.visual?.tileIndex ?? null
}

/** The groups that the palette of a tab shows. */
export function groupsForTab(tileset: Tileset | null, tab: PaletteTab) {
  const groups = sortGroups(tilesetGroups(tileset))
  if (tab === 'background') return groups.filter((group) => !isObjectGroup(group))
  return tileset && tilesetKind(tileset) === 'object' ? groups : groups.filter(isObjectGroup)
}

/** Whether the palette of the tab has a tile to select. Empty groups do not count. */
export function hasTilesForTab(tileset: Tileset, tab: PaletteTab): boolean {
  return groupsForTab(tileset, tab).some((group) => layoutSlots(group).items.length > 0)
}
