import { slotForTileIndex, slotKey, slotPosition, tileOfSlot, type SlotKey } from '../../model/tileSlots'
import type { ExtractedTile, SourceImage, Tileset, TileSource } from '../../model/types'

/*
 * The upload state and the picture of a tile in the tileset dialog. This is the only module that writes or reads `hash` and
 * `sourceOccurrences`: the hash of a tile with a slot starts with "existing-", and its first occurrence is its place on the
 * sheet, or on the source image as long as it has no slot.
 */

/** The index of a tile without a slot on the tileset. */
const NO_INDEX = -1

/** Whether the tile has a slot on the tileset. A region of a source image gets one when it is uploaded. */
export function isUploaded(tile: ExtractedTile): boolean {
  return tile.hash.startsWith('existing-')
}

/** The tile that shows a state. A new state has none yet. */
export function tileOfState(state: { sprite: { tileIndex: number } }, tiles: ExtractedTile[]): ExtractedTile | null {
  return tiles.find((tile) => isUploaded(tile) && tile.index === state.sprite.tileIndex) ?? null
}

/** Whether it is known where the tile was cut from. Otherwise its pixels exist only on the tileset. */
export function hasKnownSource(tile: ExtractedTile): boolean {
  return Boolean(tile.source)
}

type StoredTile = {
  id: number
  slot: SlotKey
  tileset: Tileset
  /** By default the image of the tileset. */
  imageUrl?: string
  /** An image that shows only this tile. */
  ownImageUrl?: string
  source?: TileSource
  /** The slot is only used as a frame of another tile. */
  isHiddenFrame?: boolean
}

/** A tile with a slot on the tileset. */
export function storedTile({ id, slot, tileset, imageUrl = tileset.imageUrl, ownImageUrl, source, isHiddenFrame }: StoredTile): ExtractedTile {
  const { col, row } = slotPosition(slot)
  const index = tileOfSlot(slot, tileset.columns)
  return {
    id,
    index,
    hash: isHiddenFrame ? `existing-frame-${index}` : `existing-${index}`,
    imageUrl: ownImageUrl ?? imageUrl,
    hasOwnImage: ownImageUrl ? true : undefined,
    sourceOccurrences: [{ x: col * tileset.tileWidth, y: row * tileset.tileHeight }],
    ...(source && { source }),
  }
}

/** A tile for a region of a source image. It has no slot yet. */
export function regionTile(id: number, { x, y, width, height }: Omit<TileSource, 'imageId' | 'url'>, image: SourceImage): ExtractedTile {
  return {
    id,
    index: NO_INDEX,
    hash: `source-${x}-${y}-${width}-${height}`,
    imageUrl: image.imageUrl,
    sourceOccurrences: [{ x, y }],
    source: { imageId: image.id, url: image.imageUrl, x, y, width, height },
  }
}

export function nextTileId(tiles: ExtractedTile[]): number {
  return Math.max(0, ...tiles.map((tile) => tile.id)) + 1
}

/** Gives a tile the slot that the server returned. It keeps the region it was cut from. */
export function withSlot(tile: ExtractedTile, slot: SlotKey, tileset: Tileset): ExtractedTile {
  return { ...tile, ...storedTile({ id: tile.id, slot, tileset }) }
}

/** Moves the region of a tile on its source image. It is drawn from there until the tileset has the new pixels. */
export function withRegionAt(tile: ExtractedTile, position: { x: number; y: number }, sourceImageUrl: string | undefined): ExtractedTile {
  return tile.source ? { ...tile, source: { ...tile.source, ...position, url: sourceImageUrl } } : tile
}

/** Every upload creates a new image of the tileset and deletes the previous one, so all its tiles need the new address. A tile with its own image keeps it. */
export function withTilesetImage(tiles: ExtractedTile[], imageUrl: string): ExtractedTile[] {
  return tiles.map((tile) => (!tile.hasOwnImage && (isUploaded(tile) || !tile.source?.url) ? { ...tile, imageUrl } : tile))
}

/** A new tile with the same picture and no slot of its own yet. */
export function copyTile(tiles: ExtractedTile[], tile: ExtractedTile): ExtractedTile {
  return { ...tile, id: nextTileId(tiles), index: NO_INDEX, hash: `copy-${tile.hash}` }
}

/** The region of a tile in the form in which it is uploaded. Without a known source, the pixels are uploaded as well. */
export function regionToUpload({ source }: ExtractedTile) {
  if (!source) return null
  const { imageId, x, y, width, height } = source
  return { sourceX: x, sourceY: y, width, height, source: { imageId, x, y } }
}

/** Applies the response to an upload of a tile. Its frames get new slots with each upload. */
export function withUploadedFrames(tiles: ExtractedTile[], tileId: number, frameTileIds: number[], tileset: Tileset): ExtractedTile[] {
  const base = tiles.find((tile) => tile.id === tileId)
  if (!base) return withTilesetImage(tiles, tileset.imageUrl)
  const slot = slotForTileIndex(base.index, tileset)
  const slots = tileset.tileMap?.[slot]?.frameSlots ?? []
  const slotById = new Map(frameTileIds.flatMap((id, index) => (index > 0 && slots[index] ? [[id, slotKey(slots[index].col, slots[index].row)]] : [])))
  slotById.set(tileId, slot)
  return withTilesetImage(tiles, tileset.imageUrl).map((tile) => {
    const next = slotById.get(tile.id)
    return next ? withSlot(tile, next, tileset) : tile
  })
}

/** The place of a tile on its own image: the sheet, or the source image as long as it has no slot. */
export function placeOnImage(tile: ExtractedTile): { x: number; y: number } | null {
  return tile.sourceOccurrences[0] ?? null
}

/** Where the pixels of a tile are drawn from. */
export function tileImage(tile: ExtractedTile): { url: string; x: number; y: number } {
  if (tile.source?.url) return { url: tile.source.url, x: tile.source.x, y: tile.source.y }
  if (tile.hasOwnImage) return { url: tile.imageUrl, x: 0, y: 0 }
  const { x, y } = placeOnImage(tile) ?? { x: 0, y: 0 }
  return { url: tile.imageUrl, x, y }
}
