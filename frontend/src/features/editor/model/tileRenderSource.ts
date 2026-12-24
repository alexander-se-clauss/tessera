import { pixelSettingsOf, type PixelSettings } from './tilePixels'
import type { Tileset } from './types'

export type TileRenderSource = {
  imageUrl: string
  tileIndex?: number
  columns?: number
  tileWidth?: number
  tileHeight?: number
  pixels?: PixelSettings
}

export function tileRenderSource(tilesets: Tileset[], tilesetId: number | null | undefined, tileIndex: number): TileRenderSource | null {
  if (!tilesetId) return null
  const tileset = tilesets.find((candidate) => candidate.id === tilesetId)
  if (!tileset) return null
  const tile = tileset.tiles.find((candidate) => candidate.index === tileIndex)
  if (tile) return { imageUrl: tile.imageUrl }
  if (tileset.tileMap) {
    return {
      imageUrl: tileset.imageUrl,
      tileIndex,
      columns: tileset.columns,
      tileWidth: tileset.tileWidth,
      tileHeight: tileset.tileHeight,
      pixels: pixelSettingsOf(tileset, tileIndex % tileset.columns, Math.floor(tileIndex / tileset.columns)),
    }
  }
  return null
}
