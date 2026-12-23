import { useCallback, type Dispatch, type SetStateAction } from 'react'
import type { ExtractedTile, Tileset } from '../../model/types'
import { assignTilesToGroup } from './groupEdits'
import { addSourceRegionTiles, type SourceRegion } from './sourceRegionTiles'
import { clearImportOffsets } from './tileOverrideEdits'
import type { GroupDraft } from './types'

type SourceRegionTilesOptions = {
  activeGroupId: string | null
  setSyntheticTiles: Dispatch<SetStateAction<ExtractedTile[]>>
  setApprovedTileIds: Dispatch<SetStateAction<number[]>>
  setOrganizeSelectedTileIds: Dispatch<SetStateAction<number[]>>
  setGroups: Dispatch<SetStateAction<GroupDraft[]>>
  setSelectedLayoutTileId: Dispatch<SetStateAction<number | null>>
}

/** Tiles from regions of the source image: selecting, assigning and their slot after the upload. */
export function useSourceRegionTiles({
  activeGroupId,
  setSyntheticTiles,
  setApprovedTileIds,
  setOrganizeSelectedTileIds,
  setGroups,
  setSelectedLayoutTileId,
}: SourceRegionTilesOptions) {
  const handleToggleSourceRegion = useCallback((regions: SourceRegion[]) => {
    const tileIds: number[] = []
    setSyntheticTiles((current) => {
      const { tiles, regionTiles } = addSourceRegionTiles(current, regions)
      tileIds.push(...regionTiles.map((tile) => tile.id))
      return tiles
    })
    window.setTimeout(() => {
      setApprovedTileIds((current) => Array.from(new Set([...current, ...tileIds])))
      setOrganizeSelectedTileIds((current) => arraysEqual(current, tileIds) ? [] : tileIds)
    }, 0)
  }, [setApprovedTileIds, setOrganizeSelectedTileIds, setSyntheticTiles])

  const handleAssignSourceRegionsToActiveGroup = useCallback((regions: SourceRegion[]) => {
    if (!activeGroupId || regions.length === 0) return []
    const tileIds: number[] = []
    const createdTiles: ExtractedTile[] = []
    setSyntheticTiles((current) => {
      const { tiles, regionTiles } = addSourceRegionTiles(current, regions)
      tileIds.push(...regionTiles.map((tile) => tile.id))
      createdTiles.push(...regionTiles)
      return tiles
    })
    window.setTimeout(() => {
      setApprovedTileIds((current) => Array.from(new Set([...current, ...tileIds])))
      setGroups((current) => assignTilesToGroup(current, activeGroupId, tileIds))
      setOrganizeSelectedTileIds([])
      setSelectedLayoutTileId(tileIds[0] ?? null)
    }, 0)
    return createdTiles
  }, [activeGroupId, setApprovedTileIds, setGroups, setOrganizeSelectedTileIds, setSelectedLayoutTileId, setSyntheticTiles])

  const handleCreateSourceRegionTile = useCallback((region: SourceRegion) => {
    let resolvedTile: ExtractedTile | null = null
    setSyntheticTiles((current) => {
      const { tiles, regionTiles } = addSourceRegionTiles(current, [region])
      resolvedTile = regionTiles[0]
      return tiles
    })
    if (!resolvedTile) {
      throw new Error('Could not create source tile for animation frame.')
    }
    setApprovedTileIds((current) => Array.from(new Set([...current, resolvedTile!.id])))
    return resolvedTile
  }, [setApprovedTileIds, setSyntheticTiles])

  const handleCommitAssignedTileSlot = useCallback((tileId: number, slot: string, tileset: Tileset) => {
    const [colRaw, rowRaw] = slot.split(',')
    const col = Number(colRaw) || 0
    const row = Number(rowRaw) || 0
    const tileIndex = row * Math.max(1, tileset.columns) + col
    setSyntheticTiles((current) => current.map((tile) => (tile.id === tileId ? { ...tile, index: tileIndex } : tile)))
    setGroups((current) => clearImportOffsets(current, tileId))
  }, [setGroups, setSyntheticTiles])

  return {
    handleToggleSourceRegion,
    handleAssignSourceRegionsToActiveGroup,
    handleCreateSourceRegionTile,
    handleCommitAssignedTileSlot,
  }
}

function arraysEqual(left: number[], right: number[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index])
}
