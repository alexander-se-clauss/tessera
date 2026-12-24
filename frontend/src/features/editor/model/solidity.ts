import { terrainCollision } from './tileCollision'
import type { TileCell, TileHitbox, Tileset } from './types'

type SolidTileResult = { tile: { metadata?: { hitbox?: TileHitbox } } | null; tileset: Tileset | null }

export function solidTileResult(tilesets: Tileset[], tilesetId: number | null | undefined, tileIndex: number): SolidTileResult | null {
  if (!tilesetId) return null
  const tileset = tilesets.find((candidate) => candidate.id === tilesetId)
  const collision = tileset && terrainCollision(tileset, tileIndex)
  return collision ? { tile: { metadata: { hitbox: collision.hitbox ?? undefined } }, tileset } : null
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
