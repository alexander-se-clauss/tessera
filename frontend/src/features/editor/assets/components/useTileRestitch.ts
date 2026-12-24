import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { useAuthErrorMessage } from '../../../auth/hooks/useAuthErrorMessage'
import { useRestitchTilesetTileMutation } from '../../api/editorApi'
import type { ExtractedTile, Tileset } from '../../model/types'
import { animationFrameTilesReady, createAnimationBlob, pixelSettings, resolveAnimationFrames, tileOverridesForFrames } from './animationFrames'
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

/** Uploads the image of a tile again after its offset or animation changed. */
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
  const pendingRestitchTileIdsRef = useRef(new Set<number>())

  const reset = useCallback(() => {
    setRestitchRevision(0)
    pendingRestitchTileIdsRef.current.clear()
  }, [])

  // Has to stay before the other effect, which must not see the tiles of a closed dialog.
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
    const tileOverrides = tileOverridesForFrames(groups)
    void createAnimationBlob({
      frames,
      tiles: syntheticTiles,
      tileOverrides,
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
          ...pixelSettings(override),
          animated: frames.length > 1,
          frameDuration: Number(override.animationFrameDuration ?? 120),
          frames: frames.length > 1
            ? frames.map((frame, index) => ({
                sourceX: index * gridW,
                sourceY: 0,
                width: gridW,
                height: gridH,
                ...pixelSettings(tileOverrides[String(frame.tileId)]),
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

  const requestRestitch = (tileId: number) => {
    pendingRestitchTileIdsRef.current.add(tileId)
    setRestitchRevision((current) => current + 1)
  }

  return requestRestitch
}
