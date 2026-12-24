import type { ExtractedTile, Tileset } from '../../model/types'
import { slotForTileIndex } from './tilesetImportUtils'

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

/** Applies the response to an upload of a tile. Its frames get new slots with each upload. */
export function withUploadedFrames(tiles: ExtractedTile[], tileId: number, frameTileIds: number[], tileset: Tileset): ExtractedTile[] {
  const base = tiles.find((tile) => tile.id === tileId)
  if (!base) return tiles
  const slot = slotForTileIndex(base.index, tileset)
  const slots = tileset.tileMap?.[slot]?.frameSlots ?? []
  const slotById = new Map(frameTileIds.flatMap((id, index) => (index > 0 && slots[index] ? [[id, `${slots[index].col},${slots[index].row}`]] : [])))
  slotById.set(tileId, slot)
  return tiles.map((tile) => {
    const next = slotById.get(tile.id)
    return next ? withSlot(tile, next, tileset) : tile
  })
}

/** Where the pixels of a tile come from. A region that was just imported is still drawn from its own source image. */
export function tileImage(tile: ExtractedTile): { url: string; x: number; y: number } {
  if (tile.source) return tile.source
  return { url: tile.imageUrl, x: tile.sourceOccurrences[0]?.x ?? 0, y: tile.sourceOccurrences[0]?.y ?? 0 }
}
