import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { useAuthErrorMessage } from '../../../auth/hooks/useAuthErrorMessage'
import { useRestitchTilesetTileMutation } from '../../api/editorApi'
import type { ExtractedTile, Tileset } from '../../model/types'
import { animationFrameTilesReady, createFilteredAnimationBlob, resolveAnimationFrames, tileOverridesForFrames } from './animationFrames'
import { slotForTileIndex } from './tilesetImportUtils'
import type { GroupDraft, TileOverride } from './types'

type TileRestitchOptions = {
  open: boolean
  projectId: number
  selectedDestinationTileset: Tileset | null
  file: File | null
  gridW: number
  gridH: number
  groups: GroupDraft[]
  syntheticTiles: ExtractedTile[]
  setSyntheticTiles: Dispatch<SetStateAction<ExtractedTile[]>>
  setError: Dispatch<SetStateAction<string | null>>
}

/** Uploads the image of a tile again after its pixels, offset or animation changed. */
export function useTileRestitch({
  open,
  projectId,
  selectedDestinationTileset,
  file,
  gridW,
  gridH,
  groups,
  syntheticTiles,
  setSyntheticTiles,
  setError,
}: TileRestitchOptions) {
  const { getMessage, isAuthFailure } = useAuthErrorMessage()
  const [restitchTile] = useRestitchTilesetTileMutation()
  const [restitchRevision, setRestitchRevision] = useState(0)
  const restitchedFilterKeysRef = useRef(new Set<string>())
  const pendingRestitchTileIdsRef = useRef(new Set<number>())

  const reset = useCallback(() => {
    setRestitchRevision(0)
    restitchedFilterKeysRef.current.clear()
    pendingRestitchTileIdsRef.current.clear()
  }, [])

  // Has to stay before the other effects, which must not see the tiles of a closed dialog.
  useEffect(() => {
    if (!open) reset()
  }, [open, reset])

  const restitchTileFromOverride = useCallback((tileId: number, override: TileOverride) => {
    const tileset = selectedDestinationTileset
    const tile = syntheticTiles.find((candidate) => candidate.id === tileId)
    const occurrence = tile?.sourceOccurrences[0]
    if (!tileset || !tile || !occurrence) return
    const [colRaw, rowRaw] = slotForTileIndex(tile.index, tileset).split(',')
    const frames = resolveAnimationFrames(tile, override, syntheticTiles)
    void createFilteredAnimationBlob({
      frames,
      tiles: syntheticTiles,
      tileOverrides: tileOverridesForFrames(groups),
      sourceFile: file,
      width: gridW,
      height: gridH,
    }).then((sourceImage) => {
      if (!sourceImage) return undefined
      return restitchTile({
        projectId,
        tilesetId: tileset.id,
        col: Number(colRaw) || 0,
        row: Number(rowRaw) || 0,
        sourceImage,
        tile: {
          clientId: String(tile.id),
          sourceX: 0,
          sourceY: 0,
          width: gridW,
          height: gridH,
          blockedColors: [],
          deletedPixels: [],
          animated: frames.length > 1,
          frameDuration: Number(override.animationFrameDuration ?? 120),
          frames: frames.length > 1
            ? frames.map((_frame, index) => ({
                sourceX: index * gridW,
                sourceY: 0,
                width: gridW,
                height: gridH,
                blockedColors: [],
                deletedPixels: [],
              }))
            : null,
        },
      }).unwrap().then((updatedTileset) => {
        setSyntheticTiles((current) => current.map((candidate) => (
          candidate.id === tileId
            ? { ...candidate, imageUrl: updatedTileset.imageUrl }
            : candidate
        )))
      })
    }).catch((persistError) => {
      if (isAuthFailure(persistError)) return
      setError(getMessage(persistError))
    })
  }, [file, getMessage, gridH, gridW, groups, isAuthFailure, projectId, restitchTile, selectedDestinationTileset, setError, setSyntheticTiles, syntheticTiles])

  useEffect(() => {
    if (pendingRestitchTileIdsRef.current.size === 0) return
    const pendingIds = Array.from(pendingRestitchTileIdsRef.current)
    pendingRestitchTileIdsRef.current.clear()
    for (const tileId of pendingIds) {
      const group = groups.find((candidate) => candidate.tileRefs.some((ref) => ref.tileId === tileId))
      const override = group ? ((group.metadata.tileOverrides ?? {}) as Record<string, TileOverride>)[String(tileId)] : undefined
      const tile = syntheticTiles.find((candidate) => candidate.id === tileId) ?? null
      if (!override || !tile) continue
      if (!animationFrameTilesReady(tile, override, syntheticTiles)) {
        pendingRestitchTileIdsRef.current.add(tileId)
        continue
      }
      restitchTileFromOverride(tileId, override)
    }
  }, [groups, restitchRevision, restitchTileFromOverride, syntheticTiles])

  useEffect(() => {
    if (!open || !selectedDestinationTileset) return
    for (const group of groups) {
      const overrides = (group.metadata.tileOverrides ?? {}) as Record<string, TileOverride>
      for (const [tileIdRaw, override] of Object.entries(overrides)) {
        if ((override.blockedColors?.length ?? 0) === 0 && (override.deletedPixels?.length ?? 0) === 0) continue
        const key = `${selectedDestinationTileset.id}:${tileIdRaw}:${JSON.stringify(override.blockedColors ?? [])}:${JSON.stringify(override.deletedPixels ?? [])}`
        if (restitchedFilterKeysRef.current.has(key)) continue
        const tileId = Number(tileIdRaw)
        if (!syntheticTiles.some((tile) => tile.id === tileId && String(tile.hash).startsWith('existing-'))) continue
        restitchedFilterKeysRef.current.add(key)
        restitchTileFromOverride(tileId, override)
      }
    }
  }, [groups, open, restitchTileFromOverride, selectedDestinationTileset, syntheticTiles])

  const requestRestitch = (tileId: number) => {
    pendingRestitchTileIdsRef.current.add(tileId)
    setRestitchRevision((current) => current + 1)
  }

  return requestRestitch
}
