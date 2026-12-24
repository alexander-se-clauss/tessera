import { useRestitchTilesetTileMutation } from '../../api/editorApi'
import type { ExtractedTile } from '../../model/types'
import { animationFrameTilesReady, createAnimationBlob, pixelSettings, resolveAnimationFrames, tileOverridesForFrames } from './animationFrames'
import { tileOverridesOf } from './tileOverrideEdits'
import { slotForTileIndex } from './tilesetImportUtils'
import type { DraftSession } from './useTilesetDraft'
import { isUploaded, withUploadedFrames } from './uploadedTile'

/** Uploads the image of a tile again after its offset or animation changed. Resolves to the change of the tiles, because the frames get new slots. */
export function useTileUpload(projectId: number) {
  const [restitchTile] = useRestitchTilesetTileMutation()

  return async ({ tileset, groups, tiles }: DraftSession, tileId: number) => {
    const tile = tiles.find((candidate) => candidate.id === tileId)
    const group = groups.find((candidate) => candidate.tileRefs.some((ref) => ref.tileId === tileId))
    const override = group && tileOverridesOf(group)[String(tileId)]
    if (!tile || !isUploaded(tile) || !override || !animationFrameTilesReady(tile, override, tiles)) return null

    const [col, row] = slotForTileIndex(tile.index, tileset).split(',').map(Number)
    const size = { width: tileset.tileWidth, height: tileset.tileHeight }
    const frames = resolveAnimationFrames(tile, override, tiles)
    const tileOverrides = tileOverridesForFrames(groups)
    const sourceImage = await createAnimationBlob({ frames, tiles, tileOverrides, ...size })
    if (!sourceImage) return null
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
        ...size,
        ...pixelSettings(override),
        animated: frames.length > 1,
        frameDuration: Number(override.animationFrameDuration ?? 120),
        frames: frames.length > 1
          ? frames.map((frame, index) => ({
              sourceX: index * size.width,
              sourceY: 0,
              ...size,
              ...pixelSettings(tileOverrides[String(frame.tileId)]),
            }))
          : null,
      },
    }).unwrap()
    // A frame can also be a tile of a group in older data. The upload copied that tile, which keeps its slot.
    const placedIds = new Set(groups.flatMap((candidate) => candidate.tileRefs.map((ref) => ref.tileId)))
    const frameTileIds = frames.map((frame) => (placedIds.has(frame.tileId) ? tile.id : frame.tileId))
    return (current: ExtractedTile[]) => withUploadedFrames(current, tile.id, frameTileIds, updatedTileset)
  }
}
