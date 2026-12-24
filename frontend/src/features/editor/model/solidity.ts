import { isComposed, savedHitbox, terrainIsSolid, type SavedCollision } from './tileCollision'
import { refByTilePosition, savedTileSettings, slotOfTile } from './tileSlots'
import type { TileCell, TileHitbox, Tileset } from './types'

type SolidTileResult = { tile: { metadata?: { hitbox?: TileHitbox } } | null; tileset: Tileset | null }

export function solidTileResult(tilesets: Tileset[], tilesetId: number | null | undefined, tileIndex: number): SolidTileResult | null {
  if (!tilesetId) return null
  const tileset = tilesets.find((candidate) => candidate.id === tilesetId)
  if (!tileset) return null

  const legacyTile = tileset.tiles.find((tile) => tile.index === tileIndex)
  if (legacyTile?.metadata?.solid) return { tile: legacyTile, tileset }

  if (!isComposed(tileset)) return null
  const slot = slotOfTile(tileIndex, tileset.columns)
  const group = tileset.groups?.find((candidate) => candidate.tiles?.includes(slot))
  if (!group) return null
  const saved = savedTileSettings<SavedCollision>(group, refByTilePosition(group, slot)?.tileId)
  if (!terrainIsSolid(group, saved)) return null
  return { tile: { metadata: { hitbox: savedHitbox(saved, tileset) ?? undefined } }, tileset }
}

type CellTiles = Record<'background' | 'foreground' | 'collision', TileCell | null>

export function cellSolidity(display: CellTiles, hasSolidObject: boolean, tilesets: Tileset[]): SolidTileResult | null {
  if (hasSolidObject || display.collision) return { tile: null, tileset: null }
  for (const cell of [display.background, display.foreground]) {
    if (!cell?.tilesetId) continue
    const solidTile = solidTileResult(tilesets, cell.tilesetId, cell.tileIndex)
    if (solidTile) return solidTile
  }
  return null
}
