import type { PixelSettings } from '../model/tilePixels'
import { slotPosition, tileOfSlot } from '../model/tileSlots'
import type { GameMap, Tileset } from '../model/types'
import type { TileImageKey } from './engine/types'

type SheetTile = {
  key: TileImageKey
  /** The section of the sheet. The tile image has the same size. */
  source: { x: number; y: number; width: number; height: number }
  /** Pixels that are not drawn. */
  pixels: PixelSettings | undefined
}

/** The sections of the image of a tileset that show its tiles. */
export function sheetTiles({ id, columns, tileWidth: width, tileHeight: height, tileMap = {} }: Tileset): SheetTile[] {
  return Object.entries(tileMap).map(([slot, pixels]) => {
    const { col, row } = slotPosition(slot)
    return { key: `${id}:${tileOfSlot(slot, columns)}`, source: { x: col * width, y: row * height, width, height }, pixels }
  })
}

/** The map with the tile size of the first tileset. The tile images decide, because a map can have been created with another size. */
export function mapWithTileSize(map: GameMap, [tileset]: Tileset[]): GameMap {
  if (!tileset || (tileset.tileWidth === map.tileWidth && tileset.tileHeight === map.tileHeight)) return map
  return { ...map, tileWidth: tileset.tileWidth, tileHeight: tileset.tileHeight }
}
