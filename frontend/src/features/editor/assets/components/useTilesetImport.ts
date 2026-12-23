import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  useListObjectTypesQuery,
  useMoveTileToTilesetGroupMutation,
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
import { appendAnimationFrame, changesTileImage, clearTileOverride, updateTileOverride } from './tileOverrideEdits'
import type { AnimationFrameRef, GroupDraft, ObjectTypeDraft, TileOverride, TilesetImportDialogProps } from './types'
import {
  OBJECTS_GROUP_ID,
  groupsFromTileset,
  slotForTileIndex,
  tilesFromTileset,
} from './tilesetImportUtils'
import { useSaveImport } from './useSaveImport'
import { useSourceRegionTiles } from './useSourceRegionTiles'
import { useTileRestitch } from './useTileRestitch'

export function useTilesetImport({
  open,
  projectId,
  availableTilesets = [],
  editingTileset = null,
  onClose,
  onImported,
}: TilesetImportDialogProps) {
  const isEditing = Boolean(editingTileset)
  const targetTileset = editingTileset
  const { getMessage, isAuthFailure } = useAuthErrorMessage()
  const [updateTilesetGroups, { isLoading: isUpdatingGroups }] = useUpdateTilesetGroupsMutation()
  const [moveTileToTilesetGroup] = useMoveTileToTilesetGroupMutation()
  const { data: existingObjectTypes = [] } = useListObjectTypesQuery(
    { projectId, tilesetId: editingTileset?.id ?? 0 },
    { skip: !open || !editingTileset },
  )

  const [step, setStep] = useState(0)
  const [savedTilesetId, setSavedTilesetId] = useState<number | null>(null)
  const [objectDrafts, setObjectDrafts] = useState<ObjectTypeDraft[]>([])

  const [assetName, setAssetName] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [imageUrl, setImageUrl] = useState('')
  const [imageSize, setImageSize] = useState({ width: 0, height: 0 })
  const [importSession, setImportSession] = useState<null | { importId: number; name: string; tiles: ExtractedTile[] }>(null)
  const [approvedTileIds, setApprovedTileIds] = useState<number[]>([])
  const [organizeSelectedTileIds, setOrganizeSelectedTileIds] = useState<number[]>([])
  const [groups, setGroups] = useState<GroupDraft[]>([])
  const [newGroupName, setNewGroupName] = useState('Ground')
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null)
  const [draggedLayoutItem, setDraggedLayoutItem] = useState<{ tileId: number | null; x: number; y: number } | null>(null)
  const [selectedLayoutTileId, setSelectedLayoutTileId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [, setIsCreatingGroup] = useState(false)
  const [gridW, setGridW] = useState(16)
  const [gridH, setGridH] = useState(16)
  const [selectedDestinationTilesetId, setSelectedDestinationTilesetId] = useState<number | ''>('')
  const [syntheticTiles, setSyntheticTiles] = useState<ExtractedTile[]>([])
  const imageUrlRef = useRef('')

  useEffect(() => {
    imageUrlRef.current = imageUrl
  }, [imageUrl])

  const resetDialog = useCallback(() => {
    setStep(0)
    setSavedTilesetId(null)
    setAssetName('')
    setFile(null)
    if (imageUrlRef.current) URL.revokeObjectURL(imageUrlRef.current)
    setImageUrl('')
    setImageSize({ width: 0, height: 0 })
    setImportSession(null)
    setApprovedTileIds([])
    setOrganizeSelectedTileIds([])
    setGroups([])
    setNewGroupName('Ground')
    setActiveGroupId(null)
    setDraggedLayoutItem(null)
    setSelectedLayoutTileId(null)
    setIsCreatingGroup(false)
    setObjectDrafts([])
    setGridW(16)
    setGridH(16)
    setSelectedDestinationTilesetId('')
    setSyntheticTiles([])
    setError(null)
  }, [])

  useEffect(() => {
    if (!open) resetDialog()
  }, [open, resetDialog])

  useEffect(() => {
    if (!open || !targetTileset || savedTilesetId !== null) return
    setStep(0)
    setError(null)
    setAssetName(targetTileset.name)
    setSelectedDestinationTilesetId(targetTileset.id)
  }, [open, savedTilesetId, targetTileset])

  useEffect(() => {
    if (!open || !isEditing || existingObjectTypes.length === 0) return
    setObjectDrafts(
      existingObjectTypes.map((ot) => ({
        id: ot.id,
        serverId: ot.id,
        name: ot.name,
        category: ot.category as ObjectTypeDraft['category'],
        tilesetId: ot.tilesetId,
        spanX: ot.spanX,
        spanY: ot.spanY,
        config: ot.config as ObjectTypeDraft['config'],
      })),
    )
  }, [open, isEditing, existingObjectTypes])

  useEffect(() => {
    if (!open) return
    if (!file) {
      if (!editingTileset) {
        if (imageUrlRef.current) URL.revokeObjectURL(imageUrlRef.current)
        setImageUrl('')
        setImageSize({ width: 0, height: 0 })
      }
      return
    }

    let cancelled = false
    const objectUrl = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      if (cancelled) { URL.revokeObjectURL(objectUrl); return }
      if (imageUrlRef.current) URL.revokeObjectURL(imageUrlRef.current)
      setImageSize({ width: image.naturalWidth, height: image.naturalHeight })
      setImageUrl(objectUrl)
      setAssetName((current) => current || file.name.replace(/\.png$/i, ''))
    }
    image.onerror = () => {
      if (!cancelled) { URL.revokeObjectURL(objectUrl); setError('Failed to load image. Make sure it is a valid PNG.') }
    }
    image.src = objectUrl
    return () => { cancelled = true }
  }, [editingTileset, file, open])

  const allTiles = useMemo(() => syntheticTiles, [syntheticTiles])
  const approvedTiles = useMemo(
    () => allTiles.filter((tile) => approvedTileIds.includes(tile.id)),
    [allTiles, approvedTileIds],
  )
  const activeGroup = groups.find((group) => group.id === activeGroupId) ?? null
  const selectedDestinationTileset = targetTileset ?? availableTilesets.find((tileset) => tileset.id === selectedDestinationTilesetId) ?? null
  const selectedDestinationIsObjectTileset = selectedDestinationTileset
    ? tilesetKind(selectedDestinationTileset) === 'object'
    : false

  const seedTilesetDraft = useCallback((tileset: Tileset | null) => {
    if (!tileset) {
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
    setSyntheticTiles((current) => {
      const sourceTiles = current.filter((tile) => !String(tile.hash).startsWith('existing-'))
      return [...seededTiles, ...sourceTiles]
    })
    setApprovedTileIds((current) => Array.from(new Set([...seededTiles.map((tile) => tile.id), ...current])))
    setGridW(tileset.tileWidth)
    setGridH(tileset.tileHeight)
    setGroups(seededGroups)
    setActiveGroupId(seededGroups[0]?.id ?? null)
    setSelectedLayoutTileId(null)
  }, [])

  const handleSelectDestinationTileset = useCallback((tilesetId: number | '') => {
    setSelectedDestinationTilesetId(tilesetId)
    const tileset = availableTilesets.find((candidate) => candidate.id === tilesetId) ?? null
    seedTilesetDraft(tileset)
  }, [availableTilesets, seedTilesetDraft])

  useEffect(() => {
    if (!activeGroupId && groups[0]) setActiveGroupId(groups[0].id)
  }, [activeGroupId, groups])

  const requestRestitch = useTileRestitch({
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
  })
  const sourceRegionTiles = useSourceRegionTiles({
    activeGroupId,
    setSyntheticTiles,
    setApprovedTileIds,
    setOrganizeSelectedTileIds,
    setGroups,
    setSelectedLayoutTileId,
  })

  const canAdvanceFromExtract = Boolean(selectedDestinationTileset) && (!!file || Boolean(targetTileset))
  const canAdvanceFromOrganize = groups.some((group) => group.tileRefs.length > 0)
  const canFinishComposedImport = targetTileset || selectedDestinationTilesetId
    ? groups.some((group) => group.tileRefs.length > 0)
    : false

  const handleUpload = async () => {
    setError(null)
    if (!selectedDestinationTileset) {
      setGroups([])
      setActiveGroupId(null)
      setSelectedLayoutTileId(null)
      setStep(1)
      return
    }
    const seededTiles = tilesFromTileset(selectedDestinationTileset)
    const seededGroups = groupsFromTileset(selectedDestinationTileset, seededTiles)
    setSyntheticTiles(seededTiles)
    setApprovedTileIds(seededTiles.map((tile) => tile.id))
    setGridW(selectedDestinationTileset.tileWidth)
    setGridH(selectedDestinationTileset.tileHeight)
    setOrganizeSelectedTileIds([])
    setGroups(seededGroups)
    setActiveGroupId(seededGroups[0]?.id ?? null)
    setSelectedLayoutTileId(null)
    setStep(1)
  }

  const handleSave = async () => {
    setError(null)
    setStep(2)
  }

  const { handleDone, isAddingTiles } = useSaveImport({
    projectId,
    availableTilesets,
    targetTileset,
    selectedDestinationTilesetId,
    file,
    gridW,
    gridH,
    groups,
    syntheticTiles,
    objectDrafts,
    existingObjectTypes,
    updateTilesetGroups,
    setError,
    onClose,
    onImported,
  })

  const handleAddGroup = () => {
    const normalizedName = newGroupName.trim()
    if (!normalizedName) return
    const nextGroup = createGroupDraft(crypto.randomUUID(), normalizedName, 'floor', 1, 1)
    setGroups((current) => {
      return [...current, nextGroup]
    })
    setActiveGroupId(nextGroup.id)
    setNewGroupName('')
    setIsCreatingGroup(false)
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
    setGroups((current) => {
      const next = edit(current)
      persistGroups(next)
      return next
    })
  }

  const deselectLayoutTile = (tileId: number) => {
    setSelectedLayoutTileId((current) => (current === tileId ? null : current))
  }

  const handleDeleteGroup = (groupId: string) => {
    if (groupId === OBJECTS_GROUP_ID) return
    editGroups((current) => current.filter((group) => group.id !== groupId))
    setActiveGroupId((current) => (current === groupId ? null : current))
    setSelectedLayoutTileId(null)
  }

  const handleAssignSelectedToGroup = () => {
    if (!activeGroup || organizeSelectedTileIds.length === 0) return
    setGroups((current) => assignTilesToGroup(current, activeGroup.id, organizeSelectedTileIds))
    setOrganizeSelectedTileIds([])
  }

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

  const handleClearTileOverride = (tileId: number, groupId: string) => {
    editGroups((current) => clearTileOverride(current, groupId, tileId))
  }

  const handleSetActiveGroupId = (groupId: string | null) => {
    setActiveGroupId(groupId)
    setSelectedLayoutTileId(null)
    setOrganizeSelectedTileIds([])
  }

  const handleToggleTile = (tileId: number) => {
    setOrganizeSelectedTileIds((current) => (current.length === 1 && current[0] === tileId ? [] : [tileId]))
  }

  const goBack = () => setStep((current) => Math.max(0, current - 1))

  return {
    // Navigation
    step,
    goBack,
    // Error
    error,
    // Loading
    isAddingTiles,
    isUpdatingGroups,
    // Can-advance
    canAdvanceFromExtract,
    canAdvanceFromOrganize,
    canFinishComposedImport,
    // Step actions
    handleUpload,
    handleSave,
    handleDone,
    // Extract step (step 0)
    assetName,
    setAssetName,
    file,
    setFile,
    imageUrl,
    imageSize,
    selectedDestinationTilesetId,
    setSelectedDestinationTilesetId: handleSelectDestinationTileset,
    targetTileset,
    // Organize step (step 1)
    allTiles,
    approvedTiles,
    gridW,
    gridH,
    activeGroup,
    groups,
    newGroupName,
    setNewGroupName,
    organizeSelectedTileIds,
    selectedLayoutTileId,
    setSelectedLayoutTileId,
    draggedLayoutItem,
    setDraggedLayoutItem,
    setOrganizeSelectedTileIds,
    handleSetActiveGroupId,
    handleToggleTile,
    handleAddGroup,
    handleCreateLocalGroup,
    handleDeleteGroup,
    handleAssignSelectedToGroup,
    handleUpdateGroupDimension,
    handleUpdateGroupTileType,
    handleUpdateGroupMeta,
    handleUpdateTileOverride,
    handleAppendAnimationFrame,
    handleClearTileOverride,
    handleMoveLayoutItem,
    handleRemoveTileFromGroup,
    handleMoveTileToGroup,
    handleMoveTileToTilesetGroup,
    handleDuplicateTileToGroup,
    handleRemoveTileFromSpecificGroup,
    ...sourceRegionTiles,
    // Review step (step 2)
    objectDrafts,
    importSession,
  }
}
