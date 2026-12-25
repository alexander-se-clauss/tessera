import { isComposed, terrainCollision } from '../model/tileCollision'
import { tileOfSlot } from '../model/tileSlots'
import type { TileHitbox, Tileset } from '../model/types'
import { tileAssetKey, type TileHitboxMap } from './engine/types'

/** The hitboxes of all solid tiles. */
export function buildTileHitboxMap(tilesets: Tileset[]): TileHitboxMap {
  const tileHitboxMap: TileHitboxMap = new Map()
  for (const tileset of tilesets) {
    const fullTile: TileHitbox = { offsetX: 0, offsetY: 0, width: tileset.tileWidth, height: tileset.tileHeight }
    const tileIndexes = isComposed(tileset)
      ? (tileset.groups ?? []).flatMap((group) => (group.tiles ?? []).map((slot) => tileOfSlot(slot, tileset.columns)))
      : tileset.tiles.map((tile) => tile.index)
    for (const tileIndex of new Set(tileIndexes)) {
      const collision = terrainCollision(tileset, tileIndex)
      const key = tileAssetKey(tileset.id, tileIndex)
      if (collision && key) tileHitboxMap.set(key, collision.hitbox ?? fullTile)
    }
  }
  return tileHitboxMap
}
