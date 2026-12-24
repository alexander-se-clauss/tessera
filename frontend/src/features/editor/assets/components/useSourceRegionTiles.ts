import { useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from 'react'
import type { ExtractedTile, SourceImage } from '../../model/types'
import { addSourceRegionTiles, createSourceRegionTile, type SourceRegion } from './sourceRegionTiles'

type SourceRegionTilesOptions = {
  sourceImage: SourceImage | null
  syntheticTiles: ExtractedTile[]
  setSyntheticTiles: Dispatch<SetStateAction<ExtractedTile[]>>
  setApprovedTileIds: Dispatch<SetStateAction<number[]>>
  setOrganizeSelectedTileIds: Dispatch<SetStateAction<number[]>>
}

/** Tiles from regions of the source image. */
export function useSourceRegionTiles({
  sourceImage,
  syntheticTiles,
  setSyntheticTiles,
  setApprovedTileIds,
  setOrganizeSelectedTileIds,
}: SourceRegionTilesOptions) {
  const sourceVersion = useRef(0)
  useEffect(() => { sourceVersion.current++ }, [sourceImage?.id])

  const handleToggleSourceRegion = useCallback((regions: SourceRegion[]) => {
    if (!sourceImage) return
    const version = sourceVersion.current
    const tileIds: number[] = []
    setSyntheticTiles((current) => {
      const { tiles, regionTiles } = addSourceRegionTiles(current, regions, sourceImage)
      tileIds.push(...regionTiles.map((tile) => tile.id))
      return tiles
    })
    window.setTimeout(() => {
      if (version !== sourceVersion.current) return
      setApprovedTileIds((current) => Array.from(new Set([...current, ...tileIds])))
      setOrganizeSelectedTileIds((current) => arraysEqual(current, tileIds) ? [] : tileIds)
    }, 0)
  }, [sourceImage, setApprovedTileIds, setOrganizeSelectedTileIds, setSyntheticTiles])

  /** For an animation frame. Always a new tile, because each frame gets its own slot. */
  const handleCreateSourceRegionTile = (region: SourceRegion) => {
    if (!sourceImage) return null
    const tile = createSourceRegionTile(syntheticTiles, region, sourceImage)
    setSyntheticTiles((current) => [...current, tile])
    setApprovedTileIds((current) => [...current, tile.id])
    return tile
  }

  return {
    handleToggleSourceRegion,
    handleCreateSourceRegionTile,
  }
}

function arraysEqual(left: number[], right: number[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index])
}
