import type { ExtractedTile, Tileset } from '../../model/types'
import { slotForTileIndex } from './tilesetImportUtils'

/** The index of a tile without a slot on the tileset. */
export const NO_INDEX = -1

/** Whether the tile has a slot on the tileset. A region of a source image gets one when it is uploaded. */
export function isUploaded(tile: ExtractedTile): boolean {
  return tile.hash.startsWith('existing-')
}

/** Gives a tile the slot ("column,row") that the server returned. It keeps the region it was cut from. */
export function withSlot(tile: ExtractedTile, slot: string, tileset: Tileset): ExtractedTile {
  const [col, row] = slot.split(',').map(Number)
  const index = row * Math.max(1, tileset.columns) + col
  return {
    ...tile,
    index,
    hash: `existing-${index}`,
    imageUrl: tileset.imageUrl,
    sourceOccurrences: [{ x: col * tileset.tileWidth, y: row * tileset.tileHeight }],
  }
}

/** Every upload creates a new image of the tileset and deletes the previous one, so all its tiles need the new address. */
export function withTilesetImage(tiles: ExtractedTile[], imageUrl: string): ExtractedTile[] {
  return tiles.map((tile) => (isUploaded(tile) || !tile.source?.url ? { ...tile, imageUrl } : tile))
}

/** A new tile with the same picture and no slot of its own yet. */
export function copyTile(tiles: ExtractedTile[], tile: ExtractedTile): ExtractedTile {
  return { ...tile, id: Math.max(0, ...tiles.map((candidate) => candidate.id)) + 1, index: NO_INDEX, hash: `copy-${tile.hash}` }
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
  const slotById = new Map(frameTileIds.flatMap((id, index) => (index > 0 && slots[index] ? [[id, `${slots[index].col},${slots[index].row}`]] : [])))
  slotById.set(tileId, slot)
  return withTilesetImage(tiles, tileset.imageUrl).map((tile) => {
    const next = slotById.get(tile.id)
    return next ? withSlot(tile, next, tileset) : tile
  })
}

/** Where the pixels of a tile are drawn from. */
export function tileImage(tile: ExtractedTile): { url: string; x: number; y: number } {
  if (tile.source?.url) return { url: tile.source.url, x: tile.source.x, y: tile.source.y }
  return { url: tile.imageUrl, x: tile.sourceOccurrences[0]?.x ?? 0, y: tile.sourceOccurrences[0]?.y ?? 0 }
}
