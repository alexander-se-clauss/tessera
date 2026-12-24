import type { TileGroup, TileHitbox, Tileset } from './types'

/** The collision settings of one tile in its group. */
export type SavedCollision = {
  solid?: boolean
  hitbox?: TileHitbox
  /** The cells of a square, row by row. */
  collisionMask?: boolean[]
}

/** Whether the tileset is one composed image with a tile map, and not a list of single tiles. */
export function isComposed(tileset: Tileset): boolean {
  return Object.keys(tileset.tileMap ?? {}).length > 0
}

/** The setting of the tile, else of its group. */
function explicitSolid(group: TileGroup, saved: SavedCollision | undefined) {
  return saved?.solid ?? group.solid ?? group.metadata?.solid
}

function solidByDefault(group: TileGroup): boolean {
  return String(group.metadata?.defaultCollision ?? 'none') === 'solid' || group.type === 'wall'
}

/** Rule for tiles that are painted on a map. */
export function terrainIsSolid(group: TileGroup, saved: SavedCollision | undefined): boolean {
  return Boolean(explicitSolid(group, saved) ?? solidByDefault(group))
}

/** Rule for tiles that are placed as objects. They are solid by default if they come from an object tileset. */
export function objectTileIsSolid(tileset: Tileset, group: TileGroup, saved: SavedCollision | undefined): boolean {
  return Boolean(explicitSolid(group, saved) ?? (solidByDefault(group) || tileset.type === 'object'))
}

/** The part of a solid tile that blocks the player, or null for the whole tile. */
export function savedHitbox(saved: SavedCollision | undefined, tileset: Tileset): TileHitbox | null {
  return saved?.hitbox ?? hitboxFromMask(saved?.collisionMask, tileset.tileWidth, tileset.tileHeight)
}

/** The box around all solid cells of a square mask in pixels, rounded outwards. Null if there is none. */
export function hitboxFromMask(mask: boolean[] | undefined, tileWidth: number, tileHeight: number): TileHitbox | null {
  if (!mask?.some(Boolean)) return null
  const maskSize = Math.sqrt(mask.length)
  if (!Number.isInteger(maskSize)) return null
  let minX = maskSize
  let minY = maskSize
  let maxX = -1
  let maxY = -1
  mask.forEach((solid, index) => {
    if (!solid) return
    const x = index % maskSize
    const y = Math.floor(index / maskSize)
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
  })
  const cellW = tileWidth / maskSize
  const cellH = tileHeight / maskSize
  return {
    offsetX: Math.floor(minX * cellW),
    offsetY: Math.floor(minY * cellH),
    width: Math.ceil((maxX - minX + 1) * cellW),
    height: Math.ceil((maxY - minY + 1) * cellH),
  }
}
