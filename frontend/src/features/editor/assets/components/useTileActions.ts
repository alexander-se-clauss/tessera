import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react'
import { useAuthErrorMessage } from '../../../auth/hooks/useAuthErrorMessage'
import { requestErrorMessage } from '../../model/requestErrorMessage'
import { slotForTileIndex, slotPosition } from '../../model/tileSlots'
import type { ExtractedTile, SourceImage } from '../../model/types'
import { createAnimationBlob, pixelSettings } from './animationFrames'
import { duplicateTileToGroup, moveTileToGroup, removeTile, restoreTile } from './groupEdits'
import { appendAnimationFrame, changesTileImage, tileOverridesOf, updateTileOverride } from './tileOverrideEdits'
import type { TileOverride } from './types'
import type { SourceRegion } from './sourceRegionTiles'
import type { StateSprite, TilesetDraftState } from './tilesetPersistence'
import { copyTile, regionToUpload, withRegionAt } from './uploadedTile'
import type { TilesetWorkspace } from './useTilesetWorkspace'

/** The tile that gets a frame, or a sprite for one of its states. */
export type PickTarget = { groupId: string; tileId: number; stateId?: string }

type TileActionsOptions = {
  workspace: TilesetWorkspace
  /** The chosen source image. A state sprite that is still uploading is dropped when it changes. */
  sourceImage?: SourceImage | null
  setError: Dispatch<SetStateAction<string | null>>
}

/** Changes of single tiles in the tileset dialog. */
export function useTileActions({ workspace, sourceImage = null, setError }: TileActionsOptions) {
  const { getMessage, isAuthFailure } = useAuthErrorMessage()
  const { activeGroup, deselectTile, editGroups, groups, persistence, requestUpload, setTiles, tiles, tileset } = workspace

  const showError = (error: unknown) => {
    if (!isAuthFailure(error)) setError(getMessage(error))
  }

  const spriteRequest = useRef(0)
  useEffect(() => { spriteRequest.current++ }, [sourceImage?.id])

  const addFrame = ({ tileId, groupId }: PickTarget, frame: ExtractedTile, settings?: TileOverride) => {
    editGroups((current) => {
      const next = appendAnimationFrame(current, groupId, tileId, { tileId: frame.id, tileIndex: frame.index, x: 0, y: 0 }, tiles)
      return settings ? updateTileOverride(next, groupId, frame.id, pixelSettings(settings)) : next
    })
    requestUpload(tileId)
  }

  const setStateSprite = ({ tileId, groupId, stateId }: PickTarget, readSprite: (state: TilesetDraftState) => StateSprite | null | Promise<StateSprite | null>) => {
    if (stateId === undefined) return
    const request = ++spriteRequest.current
    setError(null)
    persistence.addStateSprite({
      stateId,
      readSprite,
      isWanted: () => request === spriteRequest.current,
      onAdded: ({ id: spriteId, index: tileIndex }, { settings }) => editGroups((current) => {
        const group = current.find((candidate) => candidate.id === groupId)
        if (!group) return current
        const next = updateTileOverride(current, groupId, tileId, {
          stateDefs: tileOverridesOf(group)[String(tileId)]?.stateDefs?.map((def) => def.id === stateId
            ? { ...def, sprite: { x: 0, y: 0, tileIndex } }
            : def),
        })
        return settings ? updateTileOverride(next, groupId, spriteId, pixelSettings(settings)) : next
      }),
      onError: showError,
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
        const { imageId } = tile.source
        return withRegionAt(tile, position, workspace.sourceImages.find((image) => image.id === imageId)?.imageUrl)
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
      setStateSprite(target, () => ({ region: { sourceX, sourceY, width, height, source } }))
    },
    /** Uses a copy of a tile of the active group as the sprite of a state. */
    setStateSpriteFromTile: (target: PickTarget, tileId: number) => {
      const settings = activeGroup ? tileOverridesOf(activeGroup)[String(tileId)] ?? {} : {}
      setStateSprite(target, async (current) => {
        const tile = current.tiles.find((candidate) => candidate.id === tileId)
        if (!tile) return null
        const region = regionToUpload(tile)
        if (region) return { region, settings }
        const size = { width: current.tileset.tileWidth, height: current.tileset.tileHeight }
        const image = await createAnimationBlob({ frames: [{ tileId, tileIndex: tile.index, x: 0, y: 0 }], tiles: [tile], ...size })
        return image && { image, region: { sourceX: 0, sourceY: 0, ...size }, settings }
      })
    },
    moveToGroup: (tileId: number, sourceGroupId: string, targetGroupId: string) => {
      editGroups((current) => moveTileToGroup(current, tileId, sourceGroupId, targetGroupId))
      deselectTile(tileId)
    },
    moveToTileset: (tileId: number, sourceGroupId: string, targetTilesetId: number, targetGroupId: string) => {
      const tile = tiles.find((candidate) => candidate.id === tileId)
      const sourceGroup = groups.find((group) => group.id === sourceGroupId)
      if (!tileset || !sourceGroup || !tile) return
      const { col, row } = slotPosition(slotForTileIndex(tile.index, tileset))
      editGroups((current) => removeTile(current, sourceGroupId, tileId))
      deselectTile(tileId)
      persistence.moveTile({
        move: { sourceGroupId, col, row, targetTilesetId, targetGroupId },
        restore: (current) => restoreTile(current, sourceGroup, tileId),
        // Another tileset can be open by then.
        onError: (error) => {
          if (!isAuthFailure(error)) setError(requestErrorMessage(`Could not move the tile from "${tileset.name}" to another tileset.`, error))
        },
      })
    },
    duplicateToGroup: (tileId: number, sourceGroupId: string, targetGroupId: string) => {
      editGroups((current) => duplicateTileToGroup(current, tileId, sourceGroupId, targetGroupId))
    },
  }
}

export type TileActions = ReturnType<typeof useTileActions>
