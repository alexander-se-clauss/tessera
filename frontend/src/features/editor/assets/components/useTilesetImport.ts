import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  useMoveTileToTilesetGroupMutation,
  useUploadStateSpriteMutation,
  useUpdateTilesetGroupsMutation,
} from '../../api/editorApi'
import type { ExtractedTile, Tileset, TileType } from '../../model/types'
import { useAuthErrorMessage } from '../../../auth/hooks/useAuthErrorMessage'
import {
  assignTilesToGroup,
  clearTileCell,
  createGroupDraft,
  duplicateTileToGroup,
  groupDraftsToServerGroups,
  moveItemInGroup,
  moveTileToGroup,
  removeTile,
  tilesetKind,
  updateGroupDimension,
  updateGroupMeta,
  updateGroupTileType,
  type LayoutItem,
} from './groupEdits'
import { appendAnimationFrame, changesTileImage, updateTileOverride } from './tileOverrideEdits'
import type { AnimationFrameRef, GroupDraft, ObjectStateDraftDef, TileOverride, TilesetImportDialogProps } from './types'
import {
  groupsFromTileset,
  slotForTileIndex,
  tilesFromTileset,
} from './tilesetImportUtils'
import type { SourceRegion } from './sourceRegionTiles'
import { useAssignRegions } from './useAssignRegions'
import { useSourceRegionTiles } from './useSourceRegionTiles'
import { useTileRestitch } from './useTileRestitch'

export function useTilesetImport({
  open,
  projectId,
  availableTilesets = [],
  initialTilesetId = null,
}: TilesetImportDialogProps) {
  const { getMessage, isAuthFailure } = useAuthErrorMessage()
  const [updateTilesetGroups] = useUpdateTilesetGroupsMutation()
  const [uploadStateSprite] = useUploadStateSpriteMutation()
  const [moveTileToTilesetGroup] = useMoveTileToTilesetGroupMutation()

  const [step, setStep] = useState(0)
  const [file, setFile] = useState<File | null>(null)
  const [imageUrl, setImageUrl] = useState('')
  const [imageSize, setImageSize] = useState({ width: 0, height: 0 })
  const [approvedTileIds, setApprovedTileIds] = useState<number[]>([])
  const [organizeSelectedTileIds, setOrganizeSelectedTileIds] = useState<number[]>([])
  const [groups, setGroups] = useState<GroupDraft[]>([])
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null)
  const [draggedLayoutItem, setDraggedLayoutItem] = useState<{ tileId: number | null; x: number; y: number } | null>(null)
  const [selectedLayoutTileId, setSelectedLayoutTileId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [gridW, setGridW] = useState(16)
  const [gridH, setGridH] = useState(16)
  const [selectedDestinationTilesetId, setSelectedDestinationTilesetId] = useState<number | ''>('')
  const [syntheticTiles, setSyntheticTiles] = useState<ExtractedTile[]>([])
  const objectUrls = useRef<string[]>([])
  const [runningUploads, setRunningUploads] = useState(0)
  const isUploading = runningUploads > 0
  const trackUpload = async (upload: () => Promise<void>) => {
    setRunningUploads((current) => current + 1)
    try {
      await upload()
    } finally {
      setRunningUploads((current) => current - 1)
    }
  }
  /** Whether the groups have changes that still have to be sent. */
  const isUnsaved = useRef(false)

  const selectFile = (next: File | null) => {
    if (next === file) return
    setOrganizeSelectedTileIds([])
    setImageUrl('')
    setImageSize({ width: 0, height: 0 })
    setError(null)
    setFile(next)
  }

  const resetDialog = useCallback(() => {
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
    isUnsaved.current = false
  }, [])

  useEffect(() => {
    if (!open) resetDialog()
  }, [open, resetDialog])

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
  const selectedDestinationTileset = availableTilesets.find((tileset) => tileset.id === selectedDestinationTilesetId) ?? null
  const selectedDestinationIsObjectTileset = selectedDestinationTileset
    ? tilesetKind(selectedDestinationTileset) === 'object'
    : false

  /** Regions of the source image are dropped, because their IDs would collide with the tiles of the next tileset. */
  const seedTilesetDraft = useCallback((tileset: Tileset | null) => {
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
  }, [])

  /** Whether a tileset was chosen since the dialog was opened, by the user or initially. */
  const isTilesetChosen = useRef(false)

  const handleSelectDestinationTileset = useCallback((tilesetId: number | '') => {
    isTilesetChosen.current = true
    isUnsaved.current = false
    setSelectedDestinationTilesetId(tilesetId)
    const tileset = availableTilesets.find((candidate) => candidate.id === tilesetId) ?? null
    seedTilesetDraft(tileset)
  }, [availableTilesets, seedTilesetDraft])

  useEffect(() => {
    if (!open) {
      isTilesetChosen.current = false
      return
    }
    if (isTilesetChosen.current) return
    const initial = availableTilesets.find((tileset) => tileset.id === initialTilesetId && tileset.assetType === 'environment')
    if (initial) handleSelectDestinationTileset(initial.id)
  }, [availableTilesets, handleSelectDestinationTileset, initialTilesetId, open])

  useEffect(() => {
    if (!activeGroupId && groups[0]) setActiveGroupId(groups[0].id)
  }, [activeGroupId, groups])

  const { hasPendingRestitch, requestRestitch } = useTileRestitch({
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
  })
  const sourceRegionTiles = useSourceRegionTiles({
    file,
    imageUrl,
    syntheticTiles,
    setSyntheticTiles,
    setApprovedTileIds,
    setOrganizeSelectedTileIds,
  })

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
  }, [selectedDestinationIsObjectTileset])

  const persistGroups = useCallback((nextGroups: GroupDraft[]) => {
    const tileset = selectedDestinationTileset
    if (!tileset) return
    void updateTilesetGroups({
      projectId,
      tilesetId: tileset.id,
      groups: groupDraftsToServerGroups(nextGroups, tileset, syntheticTiles),
    }).unwrap().catch((persistError) => {
      if (isAuthFailure(persistError)) return
      setError(getMessage(persistError))
    })
  }, [getMessage, isAuthFailure, projectId, selectedDestinationTileset, syntheticTiles, updateTilesetGroups])

  const editGroups = (edit: (current: GroupDraft[]) => GroupDraft[]) => {
    isUnsaved.current = true
    setGroups(edit)
  }

  // Slots change during an upload, so changes wait until they are known.
  const isSavePossible = !isUploading && !hasPendingRestitch
  useEffect(() => {
    if (!isUnsaved.current || !isSavePossible) return
    isUnsaved.current = false
    persistGroups(groups)
  }, [groups, isSavePossible, persistGroups])

  const spriteRequest = useRef(0)
  useEffect(() => {
    spriteRequest.current++
  }, [open, selectedDestinationTilesetId, file])

  const handlePickStateSprite = async (region: SourceRegion, stateIndex: number) => {
    const sheet = selectedDestinationTileset
    if (!activeGroup || !sheet || !file) return
    const state = (activeGroup.metadata.stateDefs as ObjectStateDraftDef[] | undefined)?.[stateIndex]
    if (!state) return
    const request = ++spriteRequest.current
    const { sourceX, sourceY, width, height } = region
    setError(null)
    await trackUpload(async () => {
      try {
        const result = await uploadStateSprite({
          projectId, tilesetId: sheet.id, sourceImage: file,
          tile: { clientId: state.id, sourceX, sourceY, width, height },
        }).unwrap()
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

  const handleAssignSelectedToGroup = useAssignRegions({
    open,
    projectId,
    tileset: selectedDestinationTileset,
    activeGroup,
    selectedTiles: syntheticTiles.filter((tile) => organizeSelectedTileIds.includes(tile.id)),
    gridW,
    gridH,
    trackUpload,
    setSyntheticTiles,
    setError,
    onAssign: () => {
      if (!activeGroup) return
      setGroups((current) => assignTilesToGroup(current, activeGroup.id, organizeSelectedTileIds))
      setOrganizeSelectedTileIds([])
    },
    onFailed: (tileIds, tileset, groupId) => {
      if (isUnsaved.current) {
        setGroups((current) => tileIds.reduce((groups, tileId) => clearTileCell(groups, groupId, tileId), current))
      } else {
        loadDestination(tileset, groupId)
      }
    },
  })

  const handleRemoveTileFromGroup = (tileId: number) => {
    if (!activeGroup) return
    editGroups((current) => clearTileCell(current, activeGroup.id, tileId))
    deselectLayoutTile(tileId)
  }

  const handleMoveTileToGroup = (tileId: number, sourceGroupId: string, targetGroupId: string) => {
    editGroups((current) => moveTileToGroup(current, tileId, sourceGroupId, targetGroupId))
    deselectLayoutTile(tileId)
  }

  const handleMoveTileToTilesetGroup = (tileId: number, sourceGroupId: string, targetTilesetId: number, targetGroupId: string) => {
    const sourceTileset = selectedDestinationTileset
    const tile = syntheticTiles.find((candidate) => candidate.id === tileId)
    if (!sourceTileset || !tile) return
    const [colRaw, rowRaw] = slotForTileIndex(tile.index, sourceTileset).split(',')
    setGroups((current) => removeTile(current, sourceGroupId, tileId))
    deselectLayoutTile(tileId)
    void moveTileToTilesetGroup({
      projectId,
      sourceTilesetId: sourceTileset.id,
      sourceGroupId,
      col: Number(colRaw) || 0,
      row: Number(rowRaw) || 0,
      targetTilesetId,
      targetGroupId,
      duplicate: false,
    }).unwrap().catch((moveError) => {
      if (isAuthFailure(moveError)) return
      setError(getMessage(moveError))
      seedTilesetDraft(sourceTileset)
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
    if (changesTileImage(updates)) requestRestitch(tileId)
  }

  const handleAppendAnimationFrame = (baseTileId: number, groupId: string, frame: AnimationFrameRef) => {
    editGroups((current) => appendAnimationFrame(current, groupId, baseTileId, frame, syntheticTiles))
    requestRestitch(baseTileId)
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
