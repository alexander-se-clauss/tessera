import type { EditorTab, ObjectType, Tileset, TilesetTile } from '../../model/types'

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
