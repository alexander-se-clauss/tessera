import type { ExtractedTile, SourceImage } from '../../model/types'
import { isUploaded, nextTileId, regionTile } from './uploadedTile'

export type SourceRegion = { sourceX: number; sourceY: number; width: number; height: number }

type Size = { width: number; height: number }

type RegionsOptions = {
  image: Size
  tile: Size
  /** Columns and rows that are selected with one click. */
  columns: number
  rows: number
  /** Regions start at multiples of the tile size instead of at any pixel. */
  isSnapping: boolean
}

/** The regions for a click on a pixel of the image. They are moved into the image if they would end outside. */
export function regionsAt(point: { x: number; y: number }, { image, tile, columns, rows, isSnapping }: RegionsOptions): SourceRegion[] {
  const start = (position: number, tileSize: number, count: number, imageSize: number) => {
    if (!isSnapping) return Math.max(0, Math.min(imageSize - tileSize * count, position))
    const last = Math.floor(imageSize / tileSize) - count
    return Math.max(0, Math.min(last, Math.floor(position / tileSize))) * tileSize
  }
  const x = start(point.x, tile.width, columns, image.width)
  const y = start(point.y, tile.height, rows, image.height)
  const regions = Array.from({ length: columns * rows }, (_, index) => ({
    sourceX: x + (index % columns) * tile.width,
    sourceY: y + Math.floor(index / columns) * tile.height,
    ...tile,
  }))
  if (!isSnapping) return regions
  return regions.filter(({ sourceX, sourceY }) => sourceX + tile.width <= image.width && sourceY + tile.height <= image.height)
}

export function createSourceRegionTile(tiles: ExtractedTile[], { sourceX: x, sourceY: y, width, height }: SourceRegion, image: SourceImage): ExtractedTile {
  return regionTile(nextTileId(tiles), { x, y, width, height }, image)
}

/** Creates a tile for each region of the source image. A region keeps its tile until that is uploaded. */
export function addSourceRegionTiles(tiles: ExtractedTile[], regions: SourceRegion[], image: SourceImage): { tiles: ExtractedTile[]; regionTiles: ExtractedTile[] } {
  const regionTiles: ExtractedTile[] = []
  let nextTiles = tiles
  for (const region of regions) {
    const existing = nextTiles.find((tile) =>
      !isUploaded(tile) &&
      tile.source?.imageId === image.id &&
      tile.source.x === region.sourceX &&
      tile.source.y === region.sourceY,
    )
    const tile = existing ?? createSourceRegionTile(nextTiles, region, image)
    regionTiles.push(tile)
    if (!existing) nextTiles = [...nextTiles, tile]
  }
  return { tiles: nextTiles, regionTiles }
}
