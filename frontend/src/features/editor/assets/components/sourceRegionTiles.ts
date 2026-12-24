import type { ExtractedTile, SourceImage } from '../../model/types'
import { isUploaded, NO_INDEX } from './uploadedTile'

export type SourceRegion = { sourceX: number; sourceY: number; width: number; height: number }

export function createSourceRegionTile(tiles: ExtractedTile[], { sourceX: x, sourceY: y, width, height }: SourceRegion, image: SourceImage): ExtractedTile {
  return {
    id: tiles.reduce((max, tile) => Math.max(max, tile.id), 0) + 1,
    index: NO_INDEX,
    hash: `source-${x}-${y}-${width}-${height}`,
    imageUrl: image.imageUrl,
    sourceOccurrences: [{ x, y }],
    source: { imageId: image.id, url: image.imageUrl, x, y, width, height },
  }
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
