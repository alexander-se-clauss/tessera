import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import {
  useLazyGetTilesetQuery,
  useMoveTileToTilesetGroupMutation,
  useUploadStateSpriteMutation,
} from '../../api/editorApi'
import type { TileType } from '../../model/types'
import { useAuthErrorMessage } from '../../../auth/hooks/useAuthErrorMessage'
import {
  createGroupDraft,
  duplicateTileToGroup,
  moveTileToGroup,
  removeTile,
  restoreTile,
} from './groupEdits'
import { appendAnimationFrame, changesTileImage, tileOverridesOf, updateTileOverride } from './tileOverrideEdits'
import type { AnimationFrameRef, TileOverride, TilesetImportDialogProps } from './types'
import { slotForTileIndex } from './tilesetImportUtils'
import type { SourceRegion } from './sourceRegionTiles'
import { useAssignRegions } from './useAssignRegions'
import { useSourceRegionTiles } from './useSourceRegionTiles'
import { useTilesetWorkspace } from './useTilesetWorkspace'
import { withTilesetImage } from './uploadedTile'

export function useTilesetImport({
  open,
  projectId,
  availableTilesets = [],
  initialTilesetId = null,
}: TilesetImportDialogProps) {
  const { getMessage, isAuthFailure } = useAuthErrorMessage()
  const [uploadStateSprite] = useUploadStateSpriteMutation()
  const [getTileset] = useLazyGetTilesetQuery()
  const [moveTileToTilesetGroup] = useMoveTileToTilesetGroupMutation()

  const [file, setFile] = useState<File | null>(null)
  const [imageUrl, setImageUrl] = useState('')
  const [imageSize, setImageSize] = useState({ width: 0, height: 0 })
  const [approvedTileIds, setApprovedTileIds] = useState<number[]>([])
  const [organizeSelectedTileIds, setOrganizeSelectedTileIds] = useState<number[]>([])
  const [error, setError] = useState<string | null>(null)
  const [gridW, setGridW] = useState(16)
  const [gridH, setGridH] = useState(16)
  const [selectedDestinationTilesetId, setSelectedDestinationTilesetId] = useState<number | ''>('')
  const objectUrls = useRef<string[]>([])
  const selectedDestinationTileset = availableTilesets.find((tileset) => tileset.id === selectedDestinationTilesetId) ?? null
  const workspace = useTilesetWorkspace({
    projectId,
    tileset: selectedDestinationTileset,
    setError,
    // Regions of the source image are dropped, because their IDs would collide with the tiles of the next tileset.
    onLoad: (tileset, tiles) => {
      setOrganizeSelectedTileIds([])
      setApprovedTileIds(tiles.map((tile) => tile.id))
      if (!tileset) return
      setGridW(tileset.tileWidth)
      setGridH(tileset.tileHeight)
    },
  })
  const { groups, tiles: syntheticTiles, setTiles: setSyntheticTiles, activeGroup, deselectTile, editGroups, enqueue, requestUpload } = workspace

  const selectFile = (next: File | null) => {
    if (next === file) return
    setOrganizeSelectedTileIds([])
    setImageUrl('')
    setImageSize({ width: 0, height: 0 })
    setError(null)
    setFile(next)
  }

  const resetDialog = useEffectEvent(() => {
    workspace.load(null)
    setFile(null)
    setImageUrl('')
    setImageSize({ width: 0, height: 0 })
    setGridW(16)
    setGridH(16)
    setSelectedDestinationTilesetId('')
    setError(null)
  })

  useEffect(() => {
    if (!open) resetDialog()
  }, [open])

  useEffect(() => {
    if (!open || !file) return
    const objectUrl = URL.createObjectURL(file)
    objectUrls.current.push(objectUrl)
    const image = new Image()
    image.onload = () => {
      setImageSize({ width: image.naturalWidth, height: image.naturalHeight })
      setImageUrl(objectUrl)
    }
    image.onerror = () => setError('Failed to load image. Make sure it is a valid PNG.')
    image.src = objectUrl
    return () => {
      image.onload = null
      image.onerror = null
    }
  }, [file, open])

  // Tiles cut from an image are drawn from it even after another one is chosen.
  useEffect(() => {
    if (!open) return
    const urls = objectUrls.current
    return () => {
      for (const url of urls.splice(0)) URL.revokeObjectURL(url)
    }
  }, [open])

  const allTiles = useMemo(() => syntheticTiles, [syntheticTiles])
  const approvedTiles = useMemo(
    () => allTiles.filter((tile) => approvedTileIds.includes(tile.id)),
    [allTiles, approvedTileIds],
  )

  /** Whether a tileset was chosen since the dialog was opened, by the user or initially. */
  const isTilesetChosen = useRef(false)

  const handleSelectDestinationTileset = (tilesetId: number | '') => {
    isTilesetChosen.current = true
    setSelectedDestinationTilesetId(tilesetId)
    const tileset = availableTilesets.find((candidate) => candidate.id === tilesetId) ?? null
    setError(null)
    workspace.load(tileset)
  }

  const selectInitialTileset = useEffectEvent(() => {
    if (isTilesetChosen.current) return
    const initial = availableTilesets.find((tileset) => tileset.id === initialTilesetId && tileset.assetType === 'environment')
    if (initial) handleSelectDestinationTileset(initial.id)
  })
  useEffect(() => {
    if (open) selectInitialTileset()
    else isTilesetChosen.current = false
  }, [availableTilesets, initialTilesetId, open])

  const sourceRegionTiles = useSourceRegionTiles({
    file,
    imageUrl,
    syntheticTiles,
    setSyntheticTiles,
    setApprovedTileIds,
    setOrganizeSelectedTileIds,
  })

  const handleCreateLocalGroup = (id: string, name: string, tileType: TileType | 'object', width: number, height: number) => {
    const normalizedName = name.trim()
    if (!normalizedName) return
    workspace.addGroup(createGroupDraft(id, normalizedName, workspace.isObjectTileset ? 'object' : tileType, width, height), true)
  }

  const spriteRequest = useRef(0)
  useEffect(() => {
    spriteRequest.current++
  }, [open, selectedDestinationTilesetId, file])

  const handlePickStateSprite = async (region: SourceRegion, tileId: number, stateId: string) => {
    const session = workspace.session.current
    const sheet = selectedDestinationTileset
    if (!activeGroup || !sheet || !file) return
    const request = ++spriteRequest.current
    const { sourceX, sourceY, width, height } = region
    setError(null)
    await enqueue(async () => {
      try {
        const result = await uploadStateSprite({
          projectId, tilesetId: sheet.id, sourceImage: file,
          tile: { clientId: stateId, sourceX, sourceY, width, height },
        }).unwrap()
        if (session) workspace.updateTiles(session, (current) => withTilesetImage(current, result.composedImageUrl))
        if (request !== spriteRequest.current) return
        const slot = result.addedTiles[0]
        if (!slot) {
          setError('No tile was allocated for the state sprite.')
          return
        }
        const tileIndex = slot.row * sheet.columns + slot.col
        setSyntheticTiles((current) => [{
          id: Math.max(0, ...current.map((tile) => tile.id)) + 1,
          index: tileIndex,
          hash: `existing-${tileIndex}`,
          imageUrl: result.composedImageUrl,
          sourceOccurrences: [{ x: slot.col * sheet.tileWidth, y: slot.row * sheet.tileHeight }],
        }, ...current])
        editGroups((current) => current.map((group) => {
          if (group.id !== activeGroup.id) return group
          return updateTileOverride([group], group.id, tileId, {
            stateDefs: tileOverridesOf(group)[String(tileId)]?.stateDefs?.map((def) => def.id === stateId
              ? { ...def, sprite: { x: 0, y: 0, ...def.sprite, tileIndex } }
              : def),
          })[0]
        }))
      } catch (error) {
        if (request === spriteRequest.current && !isAuthFailure(error)) setError(getMessage(error))
      }
    })
  }

  const assignRegions = useAssignRegions({ projectId, draft: workspace, activeGroup, setError })
  const handleAssignSelectedToGroup = () => {
    assignRegions(syntheticTiles.filter((tile) => organizeSelectedTileIds.includes(tile.id)))
    setOrganizeSelectedTileIds([])
  }

  const handleMoveTileToGroup = (tileId: number, sourceGroupId: string, targetGroupId: string) => {
    editGroups((current) => moveTileToGroup(current, tileId, sourceGroupId, targetGroupId))
    deselectTile(tileId)
  }

  const handleMoveTileToTilesetGroup = (tileId: number, sourceGroupId: string, targetTilesetId: number, targetGroupId: string) => {
    const session = workspace.session.current
    const sourceTileset = selectedDestinationTileset
    const tile = syntheticTiles.find((candidate) => candidate.id === tileId)
    const sourceGroup = groups.find((group) => group.id === sourceGroupId)
    if (!session || !sourceTileset || !sourceGroup || !tile) return
    const [colRaw, rowRaw] = slotForTileIndex(tile.index, sourceTileset).split(',')
    editGroups((current) => removeTile(current, sourceGroupId, tileId))
    deselectTile(tileId)
    void enqueue(async () => {
      try {
        await moveTileToTilesetGroup({
          projectId,
          sourceTilesetId: sourceTileset.id,
          sourceGroupId,
          col: Number(colRaw) || 0,
          row: Number(rowRaw) || 0,
          targetTilesetId,
          targetGroupId,
          duplicate: false,
        }).unwrap()
        // The response is the target tileset, but the image of this one changed as well.
        const { data: updated } = await getTileset(sourceTileset.id)
        if (updated) workspace.updateTiles(session, (current) => withTilesetImage(current, updated.imageUrl))
      } catch (moveError) {
        // Before the next save, which would remove the tile from its group.
        workspace.updateGroups(session, (current) => restoreTile(current, sourceGroup, tileId))
        if (!isAuthFailure(moveError)) setError(getMessage(moveError))
      }
    })
  }

  const handleDuplicateTileToGroup = (tileId: number, sourceGroupId: string, targetGroupId: string) => {
    editGroups((current) => duplicateTileToGroup(current, tileId, sourceGroupId, targetGroupId))
  }

  const handleUpdateTileOverride = (tileId: number, groupId: string, updates: Partial<TileOverride>) => {
    editGroups((current) => updateTileOverride(current, groupId, tileId, updates))
    if (changesTileImage(updates)) requestUpload(tileId)
  }

  const handleAppendAnimationFrame = (baseTileId: number, groupId: string, frame: AnimationFrameRef) => {
    editGroups((current) => appendAnimationFrame(current, groupId, baseTileId, frame, syntheticTiles))
    requestUpload(baseTileId)
  }

  const handleSetActiveGroupId = (groupId: string | null) => {
    workspace.selectGroup(groupId)
    setOrganizeSelectedTileIds([])
  }

  return {
    error,
    saveError: workspace.saveError,
    retrySave: workspace.retrySave,
    file,
    setFile: selectFile,
    imageUrl,
    imageSize,
    selectedDestinationTilesetId,
    setSelectedDestinationTilesetId: handleSelectDestinationTileset,
    allTiles,
    approvedTiles,
    gridW,
    gridH,
    activeGroup,
    groups,
    organizeSelectedTileIds,
    selectedLayoutTileId: workspace.selectedTileId,
    setSelectedLayoutTileId: workspace.setSelectedTileId,
    draggedLayoutItem: workspace.draggedItem,
    setDraggedLayoutItem: workspace.setDraggedItem,
    handleSetActiveGroupId,
    enqueue,
    handleCreateLocalGroup,
    handleDeleteGroup: workspace.deleteGroup,
    handleAssignSelectedToGroup,
    handleUpdateGroupDimension: workspace.updateGroupDimension,
    handleUpdateGroupTileType: workspace.updateGroupTileType,
    handleUpdateTileOverride,
    handleAppendAnimationFrame,
    handleMoveLayoutItem: workspace.moveLayoutItem,
    handleRemoveTileFromGroup: workspace.removeTile,
    handleMoveTileToGroup,
    handleMoveTileToTilesetGroup,
    handleDuplicateTileToGroup,
    handlePickStateSprite,
    ...sourceRegionTiles,
  }
}
