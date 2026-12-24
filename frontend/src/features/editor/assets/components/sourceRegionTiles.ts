import type { ExtractedTile } from '../../model/types'
import { isUploaded } from './uploadedTile'

export type SourceRegion = { sourceX: number; sourceY: number; width: number; height: number; imageUrl: string }

export type SourceImage = { file: File; url: string }

/** The index of a tile without a slot on the tileset. */
const NO_INDEX = -1

export function createSourceRegionTile(tiles: ExtractedTile[], region: SourceRegion, image: SourceImage): ExtractedTile {
  return {
    id: tiles.reduce((max, tile) => Math.max(max, tile.id), 0) + 1,
    index: NO_INDEX,
    hash: `source-${region.sourceX}-${region.sourceY}-${region.width}-${region.height}`,
    imageUrl: region.imageUrl,
    sourceOccurrences: [{ x: region.sourceX, y: region.sourceY }],
    source: { ...image, x: region.sourceX, y: region.sourceY },
  }
}

/** Creates a tile for each region of the source image. A region keeps its tile until that is uploaded. */
export function addSourceRegionTiles(tiles: ExtractedTile[], regions: SourceRegion[], image: SourceImage): { tiles: ExtractedTile[]; regionTiles: ExtractedTile[] } {
  const regionTiles: ExtractedTile[] = []
  let nextTiles = tiles
  for (const region of regions) {
    const existing = nextTiles.find((tile) =>
      !isUploaded(tile) &&
      tile.source?.file === image.file &&
      tile.source.x === region.sourceX &&
      tile.source.y === region.sourceY,
    )
    const tile = existing ?? createSourceRegionTile(nextTiles, region, image)
    regionTiles.push(tile)
    if (!existing) nextTiles = [...nextTiles, tile]
  }
  return { tiles: nextTiles, regionTiles }
}
