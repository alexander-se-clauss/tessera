import type { ExtractedTile, SourceImage } from '../../model/types'
import { isUploaded, nextTileId, regionTile } from './uploadedTile'

export type SourceRegion = { sourceX: number; sourceY: number; width: number; height: number }

type Point = { x: number; y: number }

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
export function regionsAt(point: Point, { image, tile, columns, rows, isSnapping }: RegionsOptions): SourceRegion[] {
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

/** The same limit as for the tiles of one click. */
export const MAX_REGIONS_PER_SIDE = 32

/**
 * The regions of the rectangle between two pixels, also outside of the image, row by row.
 * Without the grid, the rectangle starts at the first pixel and grows in whole tiles towards the second one.
 */
export function regionsBetween(from: Point, to: Point, { image, tile, isSnapping }: Pick<RegionsOptions, 'image' | 'tile' | 'isSnapping'>): SourceRegion[] {
  const range = isSnapping ? gridRange : pixelRange
  const columns = range(from.x, to.x, tile.width, image.width)
  const rows = range(from.y, to.y, tile.height, image.height)
  return Array.from({ length: columns.count * rows.count }, (_, index) => ({
    sourceX: columns.start + (index % columns.count) * tile.width,
    sourceY: rows.start + Math.floor(index / columns.count) * tile.height,
    ...tile,
  }))
}

type Range = { start: number; count: number }

function gridRange(from: number, to: number, tileSize: number, imageSize: number): Range {
  const last = Math.floor(imageSize / tileSize) - 1
  if (last < 0) return { start: 0, count: 0 }
  const cell = (position: number) => Math.max(0, Math.min(last, Math.floor(position / tileSize)))
  const first = cell(from)
  const end = Math.max(first - MAX_REGIONS_PER_SIDE + 1, Math.min(first + MAX_REGIONS_PER_SIDE - 1, cell(to)))
  return { start: Math.min(first, end) * tileSize, count: Math.abs(end - first) + 1 }
}

function pixelRange(from: number, to: number, tileSize: number, imageSize: number): Range {
  if (imageSize < tileSize) return { start: 0, count: 0 }
  const count = (length: number, space: number) => Math.max(1, Math.min(MAX_REGIONS_PER_SIDE, Math.floor(space / tileSize), Math.ceil(length / tileSize)))
  if (to >= from) {
    const start = Math.max(0, Math.min(imageSize - tileSize, from))
    return { start, count: count(to - start + 1, imageSize - start) }
  }
  const end = Math.min(imageSize, Math.max(tileSize, from + 1))
  const tiles = count(end - to, end)
  return { start: end - tiles * tileSize, count: tiles }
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
