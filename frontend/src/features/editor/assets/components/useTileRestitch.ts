import { useEffect, useEffectEvent, useState, type Dispatch, type SetStateAction } from 'react'
import { useAuthErrorMessage } from '../../../auth/hooks/useAuthErrorMessage'
import { useRestitchTilesetTileMutation } from '../../api/editorApi'
import type { ExtractedTile, Tileset } from '../../model/types'
import { animationFrameTilesReady, createAnimationBlob, pixelSettings, resolveAnimationFrames, tileOverridesForFrames } from './animationFrames'
import { tileOverridesOf } from './tileOverrideEdits'
import { slotForTileIndex } from './tilesetImportUtils'
import type { GroupDraft, TileOverride } from './types'
import { isUploaded, withUploadedFrames } from './uploadedTile'

type TileRestitchOptions = {
  open: boolean
  projectId: number
  selectedDestinationTileset: Tileset | null
  /** Whether another upload is running. */
  isUploading: boolean
  trackUpload: (upload: () => Promise<void>) => Promise<void>
  gridW: number
  gridH: number
  groups: GroupDraft[]
  syntheticTiles: ExtractedTile[]
  setSyntheticTiles: Dispatch<SetStateAction<ExtractedTile[]>>
  setError: Dispatch<SetStateAction<string | null>>
}

/** Uploads the image of a tile again after its offset or animation changed. One tile at a time, because the frames get new slots. */
export function useTileRestitch({
  open,
  projectId,
  selectedDestinationTileset,
  isUploading,
  trackUpload,
  gridW,
  gridH,
  groups,
  syntheticTiles,
  setSyntheticTiles,
  setError,
}: TileRestitchOptions) {
  const { getMessage, isAuthFailure } = useAuthErrorMessage()
  const [restitchTile] = useRestitchTilesetTileMutation()
  const [pendingTileIds, setPendingTileIds] = useState<number[]>([])

  const upload = async (tileset: Tileset, tile: ExtractedTile, override: TileOverride) => {
    const [col, row] = slotForTileIndex(tile.index, tileset).split(',').map(Number)
    const frames = resolveAnimationFrames(tile, override, syntheticTiles)
    const tileOverrides = tileOverridesForFrames(groups)
    try {
      const sourceImage = await createAnimationBlob({ frames, tiles: syntheticTiles, tileOverrides, width: gridW, height: gridH })
      if (!sourceImage) return
      const updatedTileset = await restitchTile({
        projectId,
        tilesetId: tileset.id,
        col,
        row,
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
      }).unwrap()
      // A frame can also be a tile of a group in older data. The upload copied that tile, which keeps its slot.
      const placedIds = new Set(groups.flatMap((group) => group.tileRefs.map((ref) => ref.tileId)))
      const frameTileIds = frames.map((frame) => (placedIds.has(frame.tileId) ? tile.id : frame.tileId))
      setSyntheticTiles((current) => withUploadedFrames(current, tile.id, frameTileIds, updatedTileset))
    } catch (error) {
      if (!isAuthFailure(error)) setError(getMessage(error))
    }
  }

  const uploadNext = useEffectEvent(() => {
    const [tileId] = pendingTileIds
    setPendingTileIds((current) => current.filter((id) => id !== tileId))
    const tile = syntheticTiles.find((candidate) => candidate.id === tileId)
    const group = groups.find((candidate) => candidate.tileRefs.some((ref) => ref.tileId === tileId))
    const override = group && tileOverridesOf(group)[String(tileId)]
    if (!open || !selectedDestinationTileset || !tile || !isUploaded(tile) || !override) return
    if (!animationFrameTilesReady(tile, override, syntheticTiles)) return
    void trackUpload(() => upload(selectedDestinationTileset, tile, override))
  })

  useEffect(() => {
    if (pendingTileIds.length > 0 && !isUploading) uploadNext()
  }, [isUploading, pendingTileIds])

  return {
    hasPendingRestitch: pendingTileIds.length > 0,
    requestRestitch: (tileId: number) => setPendingTileIds((current) => (current.includes(tileId) ? current : [...current, tileId])),
  }
}
