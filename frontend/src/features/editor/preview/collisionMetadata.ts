import { isComposed, savedHitbox, terrainIsSolid, type SavedCollision } from '../model/tileCollision'
import { savedTileSettings, tileOfSlot } from '../model/tileSlots'
import type { TileHitbox, Tileset } from '../model/types'
import { tileAssetKey, type TileHitboxMap } from './engine/types'

/**
 * The hitboxes of all solid tiles. Unlike the editor, which uses the first group of a tile, this goes through all groups:
 * a tile is solid if any of them is solid, and the last one sets the hitbox.
 */
export function buildTileHitboxMap(tilesets: Tileset[]): TileHitboxMap {
  const tileHitboxMap: TileHitboxMap = new Map()
  for (const tileset of tilesets) {
    const fullTile: TileHitbox = { offsetX: 0, offsetY: 0, width: tileset.tileWidth, height: tileset.tileHeight }
    const add = (tileIndex: number, hitbox: TileHitbox | null | undefined) => {
      const key = tileAssetKey(tileset.id, tileIndex)
      if (key) tileHitboxMap.set(key, hitbox ?? fullTile)
    }

    if (!isComposed(tileset)) {
      for (const tile of tileset.tiles) {
        if (tile.metadata?.solid) add(tile.index, tile.metadata.hitbox)
      }
      continue
    }

    for (const group of tileset.groups ?? []) {
      // A repeated slot has a reference for each position.
      for (const [position, slot] of (group.tiles ?? []).entries()) {
        const saved = savedTileSettings<SavedCollision>(group, group.tileRefs?.[position]?.tileId)
        if (terrainIsSolid(group, saved)) add(tileOfSlot(slot, tileset.columns), savedHitbox(saved, tileset))
      }
    }
  }
  return tileHitboxMap
}
