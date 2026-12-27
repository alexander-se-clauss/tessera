import { findTileInGroups } from './tileSettings'
import type { TileGroup, TileHitbox, Tileset, TileType } from './types'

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
function terrainIsSolid(group: TileGroup, saved: SavedCollision | undefined): boolean {
  return Boolean(explicitSolid(group, saved) ?? solidByDefault(group))
}

/**
 * The collision of a tile that is painted on a map, or null if it is not solid. Without a hitbox, the whole tile is solid.
 * A tile in several groups is solid if any of them is solid, and the last one of these sets the hitbox.
 */
export function terrainCollision(tileset: Tileset, tileIndex: number): { hitbox: TileHitbox | null } | null {
  if (!isComposed(tileset)) {
    const metadata = tileset.tiles.find((tile) => tile.index === tileIndex)?.metadata
    return metadata?.solid ? { hitbox: metadata.hitbox ?? null } : null
  }
  const solid = findTileInGroups(tileset, tileIndex).filter(({ group, settings }) => terrainIsSolid(group, settings)).at(-1)
  return solid ? { hitbox: savedHitbox(solid.settings, tileset) } : null
}

/** Whether a painted tile is water that can be entered. The type of the tile comes before the one of its group. Solid water only blocks. */
export function terrainIsWater(tileset: Tileset, tileIndex: number): boolean {
  if (terrainCollision(tileset, tileIndex)) return false
  if (!isComposed(tileset)) return tileset.tiles.find((tile) => tile.index === tileIndex)?.metadata.tileType === 'water'
  return findTileInGroups(tileset, tileIndex).some(({ group, settings }) => (settings?.tileType ?? group.metadata?.tileType ?? group.type) === 'water')
}

/**
 * Whether a tile is solid when it is placed as an object: if it is solid in any of its groups.
 * It is solid by default if it comes from an object tileset.
 */
export function composedTileDefaultSolid(tileset: Tileset | undefined, tileIndex: number): boolean {
  if (!tileset || !isComposed(tileset)) return false
  return findTileInGroups(tileset, tileIndex).some(({ group, settings }) => (
    Boolean(explicitSolid(group, settings) ?? (solidByDefault(group) || tileset.type === 'object'))
  ))
}

/** The hitboxes of solid tiles without a mask, in cells of a mask. */
const FULL_CELLS: TileHitbox = { offsetX: 0, offsetY: 0, width: MASK_SIZE, height: MASK_SIZE }
const DEFAULT_CELLS: Partial<Record<TileType, TileHitbox>> = {
  water: { offsetX: 0, offsetY: 12, width: 16, height: 4 },
  object: { offsetX: 2, offsetY: 6, width: 12, height: 10 },
}

/** The hitbox in pixels of a solid tile without a mask. */
export function defaultHitbox(type: TileType, tileWidth: number, tileHeight: number): TileHitbox {
  return cellsToPixels(DEFAULT_CELLS[type] ?? FULL_CELLS, MASK_SIZE, tileWidth, tileHeight)
}

/**
 * The part of a solid tile that blocks the player, or null for the whole tile. Hitboxes are saved in pixels, but before
 * TESS-310 the tileset dialog saved them in cells of the mask. These are recognized and converted: they are the box of
 * the mask or one of the default hitboxes, and for tiles of 16 px there is no difference.
 */
export function savedHitbox(saved: SavedCollision | undefined, { tileWidth, tileHeight }: Pick<Tileset, 'tileWidth' | 'tileHeight'>): TileHitbox | null {
  const { hitbox, collisionMask } = saved ?? {}
  if (!hitbox) return hitboxFromMask(collisionMask, tileWidth, tileHeight)
  const oldHitboxes = maskRows(collisionMask)
    ? [hitboxFromMask(collisionMask, MASK_SIZE, MASK_SIZE)]
    : [FULL_CELLS, ...Object.values(DEFAULT_CELLS)]
  if (!oldHitboxes.some((old) => old && isSameHitbox(old, hitbox))) return hitbox
  return cellsToPixels(hitbox, MASK_SIZE, tileWidth, tileHeight)
}

function isSameHitbox(a: TileHitbox, b: TileHitbox): boolean {
  return a.offsetX === b.offsetX && a.offsetY === b.offsetY && a.width === b.width && a.height === b.height
}

/** Converts a box in cells of a mask with this size to pixels, rounded outwards. */
function cellsToPixels({ offsetX, offsetY, width, height }: TileHitbox, maskSize: number, tileWidth: number, tileHeight: number): TileHitbox {
  const left = Math.floor((offsetX * tileWidth) / maskSize)
  const top = Math.floor((offsetY * tileHeight) / maskSize)
  return {
    offsetX: left,
    offsetY: top,
    width: Math.ceil(((offsetX + width) * tileWidth) / maskSize) - left,
    height: Math.ceil(((offsetY + height) * tileHeight) / maskSize) - top,
  }
}

/** The cells of a mask that a hitbox in pixels touches. */
export function maskFromHitbox({ offsetX, offsetY, width, height }: TileHitbox, tileWidth: number, tileHeight: number): CollisionMask {
  const touches = (cell: number, tileSize: number, start: number, size: number) => (
    (cell * tileSize) / MASK_SIZE < start + size && ((cell + 1) * tileSize) / MASK_SIZE > start
  )
  return Array.from({ length: MASK_SIZE }, (_, y) => Array.from({ length: MASK_SIZE }, (_, x) => (
    touches(x, tileWidth, offsetX, width) && touches(y, tileHeight, offsetY, height)
  )))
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
  return cellsToPixels({ offsetX: minX, offsetY: minY, width: maxX - minX + 1, height: maxY - minY + 1 }, maskSize, tileWidth, tileHeight)
}
