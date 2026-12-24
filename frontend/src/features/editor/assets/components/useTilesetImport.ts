import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import {
  useLazyGetTilesetQuery,
  useMoveTileToTilesetGroupMutation,
  useUploadStateSpriteMutation,
} from '../../api/editorApi'
import type { Tileset, TileType } from '../../model/types'
import { useAuthErrorMessage } from '../../../auth/hooks/useAuthErrorMessage'
import {
  createGroupDraft,
  duplicateTileToGroup,
  moveItemInGroup,
  moveTileToGroup,
  removeTile,
  restoreTile,
  tilesetKind,
  updateGroupDimension,
  updateGroupMeta,
  updateGroupTileType,
  type LayoutItem,
} from './groupEdits'
import { appendAnimationFrame, changesTileImage, updateTileOverride } from './tileOverrideEdits'
import type { AnimationFrameRef, ObjectStateDraftDef, TileOverride, TilesetImportDialogProps } from './types'
import {
  groupsFromTileset,
  slotForTileIndex,
  tilesFromTileset,
} from './tilesetImportUtils'
import type { SourceRegion } from './sourceRegionTiles'
import { useAssignRegions } from './useAssignRegions'
import { useSourceRegionTiles } from './useSourceRegionTiles'
import { useTilesetDraft } from './useTilesetDraft'
import { isUploaded, withTilesetImage } from './uploadedTile'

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

  const [step, setStep] = useState(0)
  const [file, setFile] = useState<File | null>(null)
  const [imageUrl, setImageUrl] = useState('')
  const [imageSize, setImageSize] = useState({ width: 0, height: 0 })
  const [approvedTileIds, setApprovedTileIds] = useState<number[]>([])
  const [organizeSelectedTileIds, setOrganizeSelectedTileIds] = useState<number[]>([])
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null)
  const [draggedLayoutItem, setDraggedLayoutItem] = useState<{ tileId: number | null; x: number; y: number } | null>(null)
  const [selectedLayoutTileId, setSelectedLayoutTileId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [gridW, setGridW] = useState(16)
  const [gridH, setGridH] = useState(16)
  const [selectedDestinationTilesetId, setSelectedDestinationTilesetId] = useState<number | ''>('')
  const objectUrls = useRef<string[]>([])
  const selectedDestinationTileset = availableTilesets.find((tileset) => tileset.id === selectedDestinationTilesetId) ?? null
  const draft = useTilesetDraft({ projectId, tileset: selectedDestinationTileset, setError })
  const { groups, setGroups, tiles: syntheticTiles, setTiles: setSyntheticTiles, editGroups, enqueue, requestUpload } = draft

  const selectFile = (next: File | null) => {
    if (next === file) return
    setOrganizeSelectedTileIds([])
    setImageUrl('')
    setImageSize({ width: 0, height: 0 })
    setError(null)
    setFile(next)
  }

  const resetDialog = useEffectEvent(() => {
    draft.start(null)
    setStep(0)
    setFile(null)
    setImageUrl('')
    setImageSize({ width: 0, height: 0 })
    setApprovedTileIds([])
    setOrganizeSelectedTileIds([])
    setGroups([])
    setActiveGroupId(null)
    setDraggedLayoutItem(null)
    setSelectedLayoutTileId(null)
    setGridW(16)
    setGridH(16)
    setSelectedDestinationTilesetId('')
    setSyntheticTiles([])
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
  const activeGroup = groups.find((group) => group.id === activeGroupId) ?? null
  const selectedDestinationIsObjectTileset = selectedDestinationTileset
    ? tilesetKind(selectedDestinationTileset) === 'object'
    : false

  /** Regions of the source image are dropped, because their IDs would collide with the tiles of the next tileset. */
  const seedTilesetDraft = (tileset: Tileset | null) => {
    draft.start(tileset)
    setOrganizeSelectedTileIds([])
    if (!tileset) {
      setSyntheticTiles([])
      setApprovedTileIds([])
      setGroups([])
      setActiveGroupId(null)
      return
    }
    const seededTiles = tilesFromTileset(tileset)
    const isObjectTileset = tilesetKind(tileset) === 'object'
    const seededGroups = groupsFromTileset(tileset, seededTiles).map((group) => (
      isObjectTileset
        ? {
            ...group,
            metadata: {
              ...group.metadata,
              tileType: 'object',
              solid: group.metadata.solid ?? true,
              defaultCollision: group.metadata.defaultCollision ?? ((group.metadata.solid ?? true) ? 'solid' : 'none'),
            },
          }
        : group
    ))
    setSyntheticTiles(seededTiles)
    setApprovedTileIds(seededTiles.map((tile) => tile.id))
    setGridW(tileset.tileWidth)
    setGridH(tileset.tileHeight)
    setGroups(seededGroups)
    setActiveGroupId(seededGroups[0]?.id ?? null)
    setSelectedLayoutTileId(null)
  }

  /** Whether a tileset was chosen since the dialog was opened, by the user or initially. */
  const isTilesetChosen = useRef(false)

  const handleSelectDestinationTileset = (tilesetId: number | '') => {
    isTilesetChosen.current = true
    setSelectedDestinationTilesetId(tilesetId)
    const tileset = availableTilesets.find((candidate) => candidate.id === tilesetId) ?? null
    seedTilesetDraft(tileset)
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

  const loadDestination = (tileset: Tileset, groupId?: string) => {
    const seededTiles = tilesFromTileset(tileset)
    const seededGroups = groupsFromTileset(tileset, seededTiles)
    setSyntheticTiles(seededTiles)
    setApprovedTileIds(seededTiles.map((tile) => tile.id))
    setGridW(tileset.tileWidth)
    setGridH(tileset.tileHeight)
    setOrganizeSelectedTileIds([])
    setGroups(seededGroups)
    setActiveGroupId(seededGroups.find((group) => group.id === groupId)?.id ?? seededGroups[0]?.id ?? null)
    setSelectedLayoutTileId(null)
  }

  // The dialog can be opened while a save from before is still running. Changes made here are never replaced.
  const showLatestTileset = useEffectEvent(() => {
    if (!selectedDestinationTileset || !draft.session.current || draft.session.current.isChanged) return
    if (syntheticTiles.every(isUploaded)) loadDestination(selectedDestinationTileset, activeGroupId ?? undefined)
  })
  useEffect(() => { showLatestTileset() }, [selectedDestinationTileset?.updatedAt])

  useEffect(() => {
    if (!activeGroupId && groups[0]) setActiveGroupId(groups[0].id)
  }, [activeGroupId, groups])

  const sourceRegionTiles = useSourceRegionTiles({
    file,
    imageUrl,
    syntheticTiles,
    setSyntheticTiles,
    setApprovedTileIds,
    setOrganizeSelectedTileIds,
  })

  const handleUpload = async () => {
    setError(null)
    if (!selectedDestinationTileset) {
      setGroups([])
      setActiveGroupId(null)
      setSelectedLayoutTileId(null)
      setStep(1)
      return
    }
    loadDestination(selectedDestinationTileset)
    setStep(1)
  }

  const handleCreateLocalGroup = useCallback((id: string, name: string, tileType: TileType | 'object', width: number, height: number) => {
    const normalizedName = name.trim()
    if (!normalizedName) return
    const effectiveTileType = selectedDestinationIsObjectTileset ? 'object' : tileType
    const nextGroup = createGroupDraft(id, normalizedName, effectiveTileType, width, height)
    setGroups((current) => {
      return [...current, nextGroup]
    })
    setActiveGroupId(nextGroup.id)
    setSelectedLayoutTileId(null)
  }, [selectedDestinationIsObjectTileset, setGroups])

  const spriteRequest = useRef(0)
  useEffect(() => {
    spriteRequest.current++
  }, [open, selectedDestinationTilesetId, file])

  const handlePickStateSprite = async (region: SourceRegion, stateIndex: number) => {
    const session = draft.session.current
    const sheet = selectedDestinationTileset
    if (!activeGroup || !sheet || !file) return
    const state = (activeGroup.metadata.stateDefs as ObjectStateDraftDef[] | undefined)?.[stateIndex]
    if (!state) return
    const request = ++spriteRequest.current
    const { sourceX, sourceY, width, height } = region
    setError(null)
    await enqueue(async () => {
      try {
        const result = await uploadStateSprite({
          projectId, tilesetId: sheet.id, sourceImage: file,
          tile: { clientId: state.id, sourceX, sourceY, width, height },
        }).unwrap()
        if (session) draft.updateTiles(session, (current) => withTilesetImage(current, result.composedImageUrl))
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
          const defs = (group.metadata.stateDefs ?? []) as ObjectStateDraftDef[]
          const stateDefs = defs.map((def) => def.id === state.id
            ? { ...def, sprite: { x: 0, y: 0, ...def.sprite, tileIndex } }
            : def)
          return { ...group, metadata: { ...group.metadata, stateDefs } }
        }))
      } catch (error) {
        if (request === spriteRequest.current && !isAuthFailure(error)) setError(getMessage(error))
      }
    })
  }

  const deselectLayoutTile = (tileId: number) => {
    setSelectedLayoutTileId((current) => (current === tileId ? null : current))
  }

  const handleDeleteGroup = (groupId: string) => {
    editGroups((current) => current.filter((group) => group.id !== groupId))
    setActiveGroupId((current) => (current === groupId ? null : current))
    setSelectedLayoutTileId(null)
  }

  const assignRegions = useAssignRegions({ projectId, draft, activeGroup, setError })
  const handleAssignSelectedToGroup = () => {
    assignRegions(syntheticTiles.filter((tile) => organizeSelectedTileIds.includes(tile.id)))
    setOrganizeSelectedTileIds([])
  }

  const handleRemoveTileFromGroup = (tileId: number) => {
    if (!activeGroup) return
    editGroups((current) => removeTile(current, activeGroup.id, tileId))
    deselectLayoutTile(tileId)
  }

  const handleMoveTileToGroup = (tileId: number, sourceGroupId: string, targetGroupId: string) => {
    editGroups((current) => moveTileToGroup(current, tileId, sourceGroupId, targetGroupId))
    deselectLayoutTile(tileId)
  }

  const handleMoveTileToTilesetGroup = (tileId: number, sourceGroupId: string, targetTilesetId: number, targetGroupId: string) => {
    const session = draft.session.current
    const sourceTileset = selectedDestinationTileset
    const tile = syntheticTiles.find((candidate) => candidate.id === tileId)
    const sourceGroup = groups.find((group) => group.id === sourceGroupId)
    if (!session || !sourceTileset || !sourceGroup || !tile) return
    const [colRaw, rowRaw] = slotForTileIndex(tile.index, sourceTileset).split(',')
    editGroups((current) => removeTile(current, sourceGroupId, tileId))
    deselectLayoutTile(tileId)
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
        if (updated) draft.updateTiles(session, (current) => withTilesetImage(current, updated.imageUrl))
      } catch (moveError) {
        // Before the next save, which would remove the tile from its group.
        draft.updateGroups(session, (current) => restoreTile(current, sourceGroup, tileId))
        if (!isAuthFailure(moveError)) setError(getMessage(moveError))
      }
    })
  }

  const handleDuplicateTileToGroup = (tileId: number, sourceGroupId: string, targetGroupId: string) => {
    editGroups((current) => duplicateTileToGroup(current, tileId, sourceGroupId, targetGroupId))
  }

  const handleRemoveTileFromSpecificGroup = (tileId: number, groupId: string) => {
    editGroups((current) => removeTile(current, groupId, tileId))
    deselectLayoutTile(tileId)
  }

  const handleMoveLayoutItem = (source: LayoutItem, target: LayoutItem) => {
    if (!activeGroup) return
    editGroups((current) => moveItemInGroup(current, activeGroup.id, source, target))
  }

  const handleUpdateGroupDimension = (groupId: string, key: 'width' | 'height', value: number) => {
    editGroups((current) => updateGroupDimension(current, groupId, key, value))
  }

  const handleUpdateGroupMeta = (groupId: string, key: string, value: unknown) => {
    editGroups((current) => updateGroupMeta(current, groupId, key, value))
  }

  const handleUpdateGroupTileType = (groupId: string, tileType: TileType) => {
    editGroups((current) => updateGroupTileType(current, groupId, tileType))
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
    setActiveGroupId(groupId)
    setSelectedLayoutTileId(null)
    setOrganizeSelectedTileIds([])
  }

  return {
    step,
    error,
    handleUpload,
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
    selectedLayoutTileId,
    setSelectedLayoutTileId,
    draggedLayoutItem,
    setDraggedLayoutItem,
    handleSetActiveGroupId,
    enqueue,
    handleCreateLocalGroup,
    handleDeleteGroup,
    handleAssignSelectedToGroup,
    handleUpdateGroupDimension,
    handleUpdateGroupTileType,
    handleUpdateGroupMeta,
    handleUpdateTileOverride,
    handleAppendAnimationFrame,
    handleMoveLayoutItem,
    handleRemoveTileFromGroup,
    handleMoveTileToGroup,
    handleMoveTileToTilesetGroup,
    handleDuplicateTileToGroup,
    handleRemoveTileFromSpecificGroup,
    handlePickStateSprite,
    ...sourceRegionTiles,
  }
}
