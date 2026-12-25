import { layoutSlots } from '../../model/groupLayout'
import type { EditorTab, ObjectType, Tileset, TilesetTile } from '../../model/types'
import { isObjectGroup } from '../../model/utils'

/** The tabs that show the tiles of a tileset. */
export type PaletteTab = Extract<EditorTab, 'background' | 'objects'>

export function tilesetMode(tileset: Tileset): 'background' | 'object' {
  return (tileset.type ?? tileset.metadata?.type) === 'object' ? 'object' : 'background'
}

/** The tilesets that can be chosen in a tab, or null for tabs without a tileset selector. */
export function tilesetsForTab(tilesets: Tileset[], tab: EditorTab) {
  if (tab !== 'background' && tab !== 'objects') return null
  const mode = tab === 'objects' ? 'object' : 'background'
  return tilesets.filter((tileset) => tileset.assetType === 'environment' && tilesetMode(tileset) === mode)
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

export function fallbackTiles(tileset: Tileset | null, objectTypes: ObjectType[]) {
  if (!tileset) return []
  const { tiles = [] } = tileset
  const candidates = tilesetMode(tileset) === 'object'
    ? tiles
    : [
        ...tiles.filter(tile => String(tile.metadata.tileType ?? '') === 'object'),
        ...objectTypes
          .filter(type => type.tilesetId === tileset.id)
          .map(type => tiles.find(tile => tile.index === objectTypeTileIndex(type)))
          .filter((tile): tile is TilesetTile => !!tile && String(tile.metadata.tileType ?? '') !== 'object'),
      ]
  return candidates.filter((tile, index) => candidates.findIndex(other => other.index === tile.index) === index)
}

/** Whether the tiles are regions of one image, unlike in older tilesets with an image per tile. */
export function isComposed(tileset: Tileset | null): tileset is Tileset & { tileMap: NonNullable<Tileset['tileMap']> } {
  return Object.keys(tileset?.tileMap ?? {}).length > 0
}

/** The groups that the palette of a tab shows. */
export function groupsForTab(tileset: Tileset | null, tab: PaletteTab) {
  const groups = sortGroups(tilesetGroups(tileset))
  if (tab === 'background') return groups.filter((group) => !isObjectGroup(group))
  return tileset && tilesetMode(tileset) === 'object' ? groups : groups.filter(isObjectGroup)
}

/** Tiles of an older tileset that are in no group. */
export function unassignedTiles(tileset: Tileset | null) {
  const groupedIds = new Set(tilesetGroups(tileset).flatMap((group) => (group.tileRefs ?? []).map((ref) => ref.tileId)))
  return (tileset?.tiles ?? []).filter((tile) => !groupedIds.has(tile.extractedTileId))
}

/** Whether the palette of the tab has a tile to select. Empty groups do not count. */
export function hasTilesForTab(tileset: Tileset, tab: PaletteTab, objectTypes: ObjectType[]): boolean {
  const groups = groupsForTab(tileset, tab)
  if (isComposed(tileset)) return groups.some((group) => layoutSlots(group).items.length > 0)
  const tileIds = new Set((tileset.tiles ?? []).map((tile) => tile.extractedTileId))
  if (groups.some((group) => (group.tileRefs ?? []).some((ref) => tileIds.has(ref.tileId)))) return true
  if (tab === 'background') return unassignedTiles(tileset).length > 0
  return groups.length === 0 && fallbackTiles(tileset, objectTypes).length > 0
}
