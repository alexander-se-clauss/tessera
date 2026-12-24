import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react'
import { useAuthErrorMessage } from '../../../auth/hooks/useAuthErrorMessage'
import { useLazyGetTilesetQuery, useMoveTileToTilesetGroupMutation, useUploadStateSpriteMutation } from '../../api/editorApi'
import type { ExtractedTile, SourceImage, TileInstruction } from '../../model/types'
import { createAnimationBlob, pixelSettings } from './animationFrames'
import { duplicateTileToGroup, moveTileToGroup, removeTile, restoreTile } from './groupEdits'
import { appendAnimationFrame, changesTileImage, tileOverridesOf, updateTileOverride } from './tileOverrideEdits'
import { slotForTileIndex } from './tilesetImportUtils'
import type { TileOverride } from './types'
import type { SourceRegion } from './sourceRegionTiles'
import { copyTile, regionToUpload, withTilesetImage } from './uploadedTile'
import type { TilesetWorkspace } from './useTilesetWorkspace'

/** The tile that gets a frame, or a sprite for one of its states. */
export type PickTarget = { groupId: string; tileId: number; stateId?: string }

type Sprite = { image?: Blob; region: Omit<TileInstruction, 'clientId'>; settings?: TileOverride }

type TileActionsOptions = {
  projectId: number
  workspace: TilesetWorkspace
  /** The chosen source image. A state sprite that is still uploading is dropped when it changes. */
  sourceImage?: SourceImage | null
  setError: Dispatch<SetStateAction<string | null>>
}

/** Changes of single tiles in the dialogs "Import tiles" and "Edit tileset". */
export function useTileActions({ projectId, workspace, sourceImage = null, setError }: TileActionsOptions) {
  const { getMessage, isAuthFailure } = useAuthErrorMessage()
  const [uploadStateSprite] = useUploadStateSpriteMutation()
  const [getTileset] = useLazyGetTilesetQuery()
  const [moveTileToTilesetGroup] = useMoveTileToTilesetGroupMutation()
  const { activeGroup, deselectTile, editGroups, enqueue, groups, requestUpload, setTiles, tiles } = workspace

  const spriteRequest = useRef(0)
  useEffect(() => { spriteRequest.current++ }, [sourceImage?.id])

  const addFrame = ({ tileId, groupId }: PickTarget, frame: ExtractedTile, settings?: TileOverride) => {
    editGroups((current) => {
      const next = appendAnimationFrame(current, groupId, tileId, { tileId: frame.id, tileIndex: frame.index, x: 0, y: 0 }, tiles)
      return settings ? updateTileOverride(next, groupId, frame.id, pixelSettings(settings)) : next
    })
    requestUpload(tileId)
  }

  const setStateSprite = async ({ tileId, groupId, stateId }: PickTarget, readImage: () => Sprite | null | Promise<Sprite | null>) => {
    const session = workspace.session.current
    if (!session || stateId === undefined) return
    const { tileset } = session
    const request = ++spriteRequest.current
    const isCurrent = () => session === workspace.session.current && request === spriteRequest.current
    setError(null)
    await enqueue(async () => {
      try {
        const sprite = await readImage()
        if (!sprite) return
        const result = await uploadStateSprite({
          projectId,
          tilesetId: tileset.id,
          ...(sprite.image && { sourceImage: sprite.image }),
          tile: { clientId: stateId, ...sprite.region, ...(sprite.settings && pixelSettings(sprite.settings)) },
        }).unwrap()
        workspace.updateTiles(session, (current) => withTilesetImage(current, result.composedImageUrl))
        if (!isCurrent()) return
        const slot = result.addedTiles[0]
        if (!slot) {
          setError('No tile was allocated for the state sprite.')
          return
        }
        const tileIndex = slot.row * tileset.columns + slot.col
        const { source } = sprite.region
        const spriteId = Math.max(0, ...session.tiles.map((tile) => tile.id)) + 1
        workspace.updateTiles(session, (current) => [{
          id: spriteId,
          index: tileIndex,
          hash: `existing-${tileIndex}`,
          imageUrl: result.composedImageUrl,
          sourceOccurrences: [{ x: slot.col * tileset.tileWidth, y: slot.row * tileset.tileHeight }],
          ...(source && { source: { ...source, width: sprite.region.width, height: sprite.region.height } }),
        }, ...current])
        editGroups((current) => {
          const group = current.find((candidate) => candidate.id === groupId)
          if (!group) return current
          const next = updateTileOverride(current, groupId, tileId, {
            stateDefs: tileOverridesOf(group)[String(tileId)]?.stateDefs?.map((def) => def.id === stateId
              ? { ...def, sprite: { x: 0, y: 0, tileIndex } }
              : def),
          })
          return sprite.settings ? updateTileOverride(next, groupId, spriteId, pixelSettings(sprite.settings)) : next
        })
      } catch (error) {
        if (isCurrent() && !isAuthFailure(error)) setError(getMessage(error))
      }
    })
  }

  return {
    updateOverride: (tileId: number, groupId: string, updates: Partial<TileOverride>) => {
      editGroups((current) => updateTileOverride(current, groupId, tileId, updates))
      if (changesTileImage(updates)) requestUpload(tileId)
    },
    /**
     * Moves a tile on its source image. It is cut again into the same slot. A frame is uploaded together with the
     * tile that it belongs to.
     */
    moveRegion: (tileId: number, ownerId: number, position: { x: number; y: number }) => {
      setTiles((current) => current.map((tile) => {
        if (tile.id !== tileId || !tile.source) return tile
        const url = workspace.sourceImages.find((image) => image.id === tile.source!.imageId)?.imageUrl
        return { ...tile, source: { ...tile.source, ...position, url } }
      }))
      requestUpload(ownerId)
      // In older data, a frame can be a tile of a group as well.
      if (tileId !== ownerId) requestUpload(tileId)
    },
    addFrame,
    /** Adds a copy of a tile of the active group as a frame. The copy gets its own slot, so it does not depend on the original. */
    addFrameFromTile: (target: PickTarget, tileId: number) => {
      const tile = tiles.find((candidate) => candidate.id === tileId)
      if (!tile || !activeGroup) return
      const settings = tileOverridesOf(activeGroup)[String(tileId)] ?? {}
      const copy = copyTile(tiles, tile)
      setTiles((current) => [...current, copy])
      addFrame(target, copy, settings)
    },
    setStateSpriteFromImage: (target: PickTarget, { sourceX, sourceY, width, height }: SourceRegion) => {
      if (!sourceImage) return
      const source = { imageId: sourceImage.id, x: sourceX, y: sourceY }
      void setStateSprite(target, () => ({ region: { sourceX, sourceY, width, height, source } }))
    },
    /** Uses a copy of a tile of the active group as the sprite of a state. */
    setStateSpriteFromTile: (target: PickTarget, tileId: number) => {
      const session = workspace.session.current
      const settings = activeGroup ? tileOverridesOf(activeGroup)[String(tileId)] ?? {} : {}
      void setStateSprite(target, async () => {
        // Read when it is sent, because earlier requests replace the image of the tileset.
        const tile = session?.tiles.find((candidate) => candidate.id === tileId)
        if (!session || !tile) return null
        const region = regionToUpload(tile)
        if (region) return { region, settings }
        const size = { width: session.tileset.tileWidth, height: session.tileset.tileHeight }
        const image = await createAnimationBlob({ frames: [{ tileId, tileIndex: tile.index, x: 0, y: 0 }], tiles: [tile], ...size })
        return image && { image, region: { sourceX: 0, sourceY: 0, ...size }, settings }
      })
    },
    moveToGroup: (tileId: number, sourceGroupId: string, targetGroupId: string) => {
      editGroups((current) => moveTileToGroup(current, tileId, sourceGroupId, targetGroupId))
      deselectTile(tileId)
    },
    moveToTileset: (tileId: number, sourceGroupId: string, targetTilesetId: number, targetGroupId: string) => {
      const session = workspace.session.current
      const tile = tiles.find((candidate) => candidate.id === tileId)
      const sourceGroup = groups.find((group) => group.id === sourceGroupId)
      if (!session || !sourceGroup || !tile) return
      const sourceTilesetId = session.tileset.id
      const [col, row] = slotForTileIndex(tile.index, session.tileset).split(',').map(Number)
      editGroups((current) => removeTile(current, sourceGroupId, tileId))
      deselectTile(tileId)
      void enqueue(async () => {
        try {
          await moveTileToTilesetGroup({ projectId, sourceTilesetId, sourceGroupId, col, row, targetTilesetId, targetGroupId, duplicate: false }).unwrap()
          // The response is the target tileset, but the image of this one changed as well.
          const { data: updated } = await getTileset(sourceTilesetId)
          if (updated) workspace.updateTiles(session, (current) => withTilesetImage(current, updated.imageUrl))
        } catch (moveError) {
          // Before the next save, which would remove the tile from its group.
          workspace.updateGroups(session, (current) => restoreTile(current, sourceGroup, tileId))
          if (!isAuthFailure(moveError)) setError(getMessage(moveError))
        }
      })
    },
    duplicateToGroup: (tileId: number, sourceGroupId: string, targetGroupId: string) => {
      editGroups((current) => duplicateTileToGroup(current, tileId, sourceGroupId, targetGroupId))
    },
  }
}

export type TileActions = ReturnType<typeof useTileActions>
