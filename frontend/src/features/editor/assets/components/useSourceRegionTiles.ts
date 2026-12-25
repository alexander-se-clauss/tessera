import { useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from 'react'
import type { ExtractedTile, SourceImage } from '../../model/types'
import { addSourceRegionTiles, createSourceRegionTile, type SourceRegion } from './sourceRegionTiles'

type SourceRegionTilesOptions = {
  sourceImage: SourceImage | null
  tiles: ExtractedTile[]
  setTiles: Dispatch<SetStateAction<ExtractedTile[]>>
  setSelectedTileIds: Dispatch<SetStateAction<number[]>>
}

/** Tiles from regions of the source image. */
export function useSourceRegionTiles({
  sourceImage,
  tiles,
  setTiles,
  setSelectedTileIds,
}: SourceRegionTilesOptions) {
  const sourceVersion = useRef(0)
  useEffect(() => { sourceVersion.current++ }, [sourceImage?.id])

  const toggleRegions = useCallback((regions: SourceRegion[]) => {
    if (!sourceImage) return
    const version = sourceVersion.current
    let tileIds: number[] = []
    setTiles((current) => {
      const { tiles: nextTiles, regionTiles } = addSourceRegionTiles(current, regions, sourceImage)
      // Replaced and not extended, because React can call this twice.
      tileIds = regionTiles.map((tile) => tile.id)
      return nextTiles
    })
    window.setTimeout(() => {
      if (version !== sourceVersion.current) return
      setSelectedTileIds((current) => arraysEqual(current, tileIds) ? [] : tileIds)
    }, 0)
  }, [sourceImage, setSelectedTileIds, setTiles])

  /** For an animation frame. Always a new tile, because each frame gets its own slot. */
  const createRegionTile = (region: SourceRegion) => {
    if (!sourceImage) return null
    const tile = createSourceRegionTile(tiles, region, sourceImage)
    setTiles((current) => [...current, tile])
    return tile
  }

  return {
    toggleRegions,
    createRegionTile,
  }
}

function arraysEqual(left: number[], right: number[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index])
}
