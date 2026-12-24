import { useRestitchTilesetTileMutation } from '../../api/editorApi'
import { slotForTileIndex, slotPosition } from '../../model/tileSlots'
import type { ExtractedTile } from '../../model/types'
import { animationFrameTilesReady, createAnimationBlob, pixelSettings, resolveAnimationFrames, tileOverridesForFrames } from './animationFrames'
import { tileOverridesOf } from './tileOverrideEdits'
import type { DraftSession } from './useTilesetDraft'
import { hasKnownSource, isUploaded, regionToUpload, withUploadedFrames } from './uploadedTile'

/** Uploads the image of a tile again after its position or animation changed. Resolves to the change of the tiles, because the frames get new slots. */
export function useTileUpload(projectId: number) {
  const [restitchTile] = useRestitchTilesetTileMutation()

  return async ({ tileset, groups, tiles }: DraftSession, tileId: number) => {
    const tile = tiles.find((candidate) => candidate.id === tileId)
    const group = groups.find((candidate) => candidate.tileRefs.some((ref) => ref.tileId === tileId))
    const settings = tileOverridesForFrames(groups)
    const isSprite = tile && Object.values(settings).some((candidate) => candidate.stateDefs?.some((state) => state.sprite?.tileIndex === tile.index))
    // The tile can have been removed since its change.
    if (!tile || !isUploaded(tile) || !(group || isSprite)) return null
    const override = (group ? tileOverridesOf(group) : settings)[String(tileId)] ?? {}
    if (!animationFrameTilesReady(tile, override, tiles)) return null

    const { col, row } = slotPosition(slotForTileIndex(tile.index, tileset))
    const size = { width: tileset.tileWidth, height: tileset.tileHeight }
    const frames = resolveAnimationFrames(tile, override, tiles)
    const frameTiles = frames.map((frame) => tiles.find((candidate) => candidate.id === frame.tileId)!)
    const sourceImage = await createAnimationBlob({ frames, tiles, ...size })
    if (!sourceImage && !frameTiles.every(hasKnownSource)) return null
    const updatedTileset = await restitchTile({
      projectId,
      tilesetId: tileset.id,
      col,
      row,
      ...(sourceImage && { sourceImage }),
      tile: {
        clientId: String(tile.id),
        ...(regionToUpload(tile) ?? { sourceX: 0, sourceY: 0, ...size }),
        ...pixelSettings(override),
        animated: frames.length > 1,
        frameDuration: Number(override.animationFrameDuration ?? 120),
        frames: frames.length > 1
          ? frames.map((frame, index) => ({
              ...(regionToUpload(frameTiles[index]) ?? { sourceX: index * size.width, sourceY: 0, ...size }),
              ...pixelSettings(settings[String(frame.tileId)]),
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
