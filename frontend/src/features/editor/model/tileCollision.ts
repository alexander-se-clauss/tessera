import type { TileGroup, TileHitbox, Tileset } from './types'

/** Cells of a mask in each direction, whatever the tile size of the tileset is. */
export const MASK_SIZE = 16

/** The solid cells of a tile: rows with `MASK_SIZE` cells each. */
export type CollisionMask = boolean[][]

/** The tileset dialog saves rows. One flat list of a square, row by row, is accepted as well. */
export type SavedMask = CollisionMask | boolean[]

/** The collision settings of one tile in its group. */
export type SavedCollision = {
  solid?: boolean
  hitbox?: TileHitbox
  collisionMask?: SavedMask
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

/** The rows of a saved mask, or null if there is no valid one. A flat list keeps its own number of cells. */
function maskRows(saved: SavedMask | null | undefined): boolean[][] | null {
  if (!saved?.length) return null
  if (saved.some(Array.isArray)) {
    const rows = saved as CollisionMask
    return Array.from({ length: MASK_SIZE }, (_, y) => Array.from({ length: MASK_SIZE }, (_, x) => Boolean(rows[y]?.[x])))
  }
  const size = Math.sqrt(saved.length)
  if (!Number.isInteger(size)) return null
  return Array.from({ length: size }, (_, y) => (saved as boolean[]).slice(y * size, (y + 1) * size))
}

/** A saved mask with `MASK_SIZE` cells in each direction, or null if there is no valid one. */
export function readMask(saved: SavedMask | null | undefined): CollisionMask | null {
  const rows = maskRows(saved)
  if (!rows) return null
  const cell = (index: number) => Math.floor((index * rows.length) / MASK_SIZE)
  return Array.from({ length: MASK_SIZE }, (_, y) => Array.from({ length: MASK_SIZE }, (_, x) => rows[cell(y)][cell(x)]))
}

/** The box around all solid cells of a mask in pixels, rounded outwards. Null if there is none. */
export function hitboxFromMask(saved: SavedMask | null | undefined, tileWidth: number, tileHeight: number): TileHitbox | null {
  const rows = maskRows(saved)
  if (!rows) return null
  const mask = rows.flat()
  if (!mask.some(Boolean)) return null
  const maskSize = rows.length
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
