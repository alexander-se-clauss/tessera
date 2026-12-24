import type { ExtractedTile, SourceImage } from '../../model/types'
import { isUploaded, nextTileId, regionTile } from './uploadedTile'

export type SourceRegion = { sourceX: number; sourceY: number; width: number; height: number }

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
