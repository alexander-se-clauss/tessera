import {
  useAssignTileToTilesetGroupMutation,
  useLazyGetTilesetQuery,
  useMoveTileToTilesetGroupMutation,
  useRestitchTilesetTileMutation,
  useUpdateTilesetGroupsMutation,
  useUpdateTilesetMutation,
  useUploadStateSpriteMutation,
} from '../../api/editorApi'
import { slotForTileIndex, slotPosition } from '../../model/tileSlots'
import type { ExtractedTile } from '../../model/types'
import { animationFrameTilesReady, createAnimationBlob, pixelSettings, resolveAnimationFrames, tileOverridesForFrames } from './animationFrames'
import { tilesetKind } from './groupEdits'
import { tileOverridesOf } from './tileOverrideEdits'
import type { TilesetRequests } from './tilesetPersistence'
import { hasKnownSource, isUploaded, regionToUpload, withUploadedFrames } from './uploadedTile'

/** The API calls for `TilesetPersistence`, which decides when they are sent. */
export function useTilesetRequests(projectId: number): TilesetRequests {
  const [updateTilesetGroups] = useUpdateTilesetGroupsMutation()
  const [restitchTile] = useRestitchTilesetTileMutation()
  const [assignTileToGroup] = useAssignTileToTilesetGroupMutation()
  const [uploadStateSprite] = useUploadStateSpriteMutation()
  const [moveTileToTilesetGroup] = useMoveTileToTilesetGroupMutation()
  const [getTileset] = useLazyGetTilesetQuery()
  const [updateTileset] = useUpdateTilesetMutation()

  /** After the position or the animation of the tile changed. The frames get new slots with each upload. */
  const uploadTile: TilesetRequests['uploadTile'] = async ({ tileset, groups, tiles }, tileId) => {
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

  return {
    saveGroups: (tilesetId, groups) => updateTilesetGroups({ projectId, tilesetId, groups }).unwrap(),
    uploadTile,
    assignTile: async (tilesetId, groupId, tile, settings) => {
      const region = regionToUpload(tile)
      if (!region) throw new Error('The tile has no source image.')
      return assignTileToGroup({
        projectId,
        tilesetId,
        groupId,
        tile: { clientId: String(tile.id), ...region, ...pixelSettings(settings), animated: false, frames: null },
      }).unwrap()
    },
    addStateSprite: (tilesetId, stateId, { image, region, settings }) => uploadStateSprite({
      projectId,
      tilesetId,
      ...(image && { sourceImage: image }),
      tile: { clientId: stateId, ...region, ...(settings && pixelSettings(settings)) },
    }).unwrap(),
    moveTile: async (sourceTilesetId, move) => {
      await moveTileToTilesetGroup({ projectId, sourceTilesetId, ...move, duplicate: false }).unwrap()
      // The response is the target tileset, but the image of this one changed as well.
      return (await getTileset(sourceTilesetId)).data
    },
    saveDetails: async (tileset, changes) => {
      const type = changes.type ?? tilesetKind(tileset)
      // The request replaces the number of rows as well, which grows with each new tile.
      const { data: latest = tileset } = await getTileset(tileset.id)
      return updateTileset({
        tilesetId: tileset.id,
        body: {
          name: changes.name ?? latest.name,
          type,
          assetType: latest.assetType,
          tileWidth: latest.tileWidth,
          tileHeight: latest.tileHeight,
          columns: latest.columns,
          rows: latest.rows,
          margin: latest.margin,
          spacing: latest.spacing,
          metadata: { ...(latest.metadata ?? {}), type },
        },
      }).unwrap()
    },
  }
}
