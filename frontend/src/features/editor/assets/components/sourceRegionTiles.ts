import type { ExtractedTile } from '../../model/types'

export type SourceRegion = { sourceX: number; sourceY: number; width: number; height: number; imageUrl: string }

/** Creates a tile for each region of the source image. A region that already has a tile keeps it. */
export function addSourceRegionTiles(tiles: ExtractedTile[], regions: SourceRegion[]): { tiles: ExtractedTile[]; regionTiles: ExtractedTile[] } {
  const regionTiles: ExtractedTile[] = []
  let nextTiles = tiles
  let nextId = tiles.reduce((max, tile) => Math.max(max, tile.id), 0) + 1
  for (const region of regions) {
    const existing = nextTiles.find((tile) =>
      tile.sourceOccurrences[0]?.x === region.sourceX &&
      tile.sourceOccurrences[0]?.y === region.sourceY &&
      tile.imageUrl === region.imageUrl,
    )
    if (existing) {
      regionTiles.push(existing)
      continue
    }
    const created: ExtractedTile = {
      id: nextId,
      index: nextId - 1,
      hash: `source-${region.sourceX}-${region.sourceY}-${region.width}-${region.height}`,
      imageUrl: region.imageUrl,
      sourceOccurrences: [{ x: region.sourceX, y: region.sourceY }],
    }
    regionTiles.push(created)
    nextTiles = [...nextTiles, created]
    nextId += 1
  }
  return { tiles: nextTiles, regionTiles }
}
