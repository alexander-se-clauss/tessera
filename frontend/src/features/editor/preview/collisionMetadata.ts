import { isComposed, terrainCollision, terrainIsWater } from '../model/tileCollision'
import { tileOfSlot } from '../model/tileSlots'
import type { TileHitbox, Tileset } from '../model/types'
import { tileAssetKey, type TileHitboxMap, type WaterTiles } from './engine/types'

/** The hitboxes of all solid tiles. */
export function buildTileHitboxMap(tilesets: Tileset[]): TileHitboxMap {
  const tileHitboxMap: TileHitboxMap = new Map()
  for (const tileset of tilesets) {
    const fullTile: TileHitbox = { offsetX: 0, offsetY: 0, width: tileset.tileWidth, height: tileset.tileHeight }
    for (const tileIndex of tileIndexes(tileset)) {
      const collision = terrainCollision(tileset, tileIndex)
      const key = tileAssetKey(tileset.id, tileIndex)
      if (collision && key) tileHitboxMap.set(key, collision.hitbox ?? fullTile)
    }
  }
  return tileHitboxMap
}

/** All tiles that are water and not solid. */
export function findWaterTiles(tilesets: Tileset[]): WaterTiles {
  return new Set(tilesets.flatMap((tileset) => (
    [...tileIndexes(tileset)].filter((tileIndex) => terrainIsWater(tileset, tileIndex)).flatMap((tileIndex) => tileAssetKey(tileset.id, tileIndex) ?? [])
  )))
}

function tileIndexes(tileset: Tileset): Set<number> {
  return new Set(isComposed(tileset)
    ? (tileset.groups ?? []).flatMap((group) => (group.tiles ?? []).map((slot) => tileOfSlot(slot, tileset.columns)))
    : tileset.tiles.map((tile) => tile.index))
}
