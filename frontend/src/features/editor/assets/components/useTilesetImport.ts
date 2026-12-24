import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { useStoreSourceImageMutation } from '../../api/editorApi'
import type { SourceImage, TileType } from '../../model/types'
import { useAuthErrorMessage } from '../../../auth/hooks/useAuthErrorMessage'
import { createGroupDraft } from './groupEdits'
import type { TilesetImportDialogProps } from './types'
import { useAssignRegions } from './useAssignRegions'
import { useSourceRegionTiles } from './useSourceRegionTiles'
import { useTileActions } from './useTileActions'
import { useTilesetWorkspace } from './useTilesetWorkspace'

export function useTilesetImport({
  open,
  projectId,
  availableTilesets = [],
  initialTilesetId = null,
}: TilesetImportDialogProps) {

  const { getMessage, isAuthFailure } = useAuthErrorMessage()
  const [storeSourceImage] = useStoreSourceImageMutation()
  const [sourceImage, setSourceImage] = useState<SourceImage | null>(null)
  /** Name of the file while it is uploaded. */
  const [uploadingFileName, setUploadingFileName] = useState<string | null>(null)
  const imageRequest = useRef(0)
  const [approvedTileIds, setApprovedTileIds] = useState<number[]>([])
  const [organizeSelectedTileIds, setOrganizeSelectedTileIds] = useState<number[]>([])
  const [error, setError] = useState<string | null>(null)
  const [gridW, setGridW] = useState(16)
  const [gridH, setGridH] = useState(16)
  const [selectedDestinationTilesetId, setSelectedDestinationTilesetId] = useState<number | ''>('')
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
  const { tiles: syntheticTiles, setTiles: setSyntheticTiles, activeGroup } = workspace

  /** Drops the current image, and an upload that is still running. */
  const clearSourceImage = () => {
    setOrganizeSelectedTileIds([])
    setSourceImage(null)
    setUploadingFileName(null)
    return ++imageRequest.current
  }

  /** The image is stored first, because the tiles refer to it. */
  const selectFile = async (file: File | null) => {
    const request = clearSourceImage()
    setError(null)
    if (!file) return
    setUploadingFileName(file.name)
    try {
      const stored = await storeSourceImage({ projectId, file }).unwrap()
      if (request === imageRequest.current) setSourceImage(stored)
    } catch (reason) {
      if (request === imageRequest.current && !isAuthFailure(reason)) setError(getMessage(reason))
    } finally {
      if (request === imageRequest.current) setUploadingFileName(null)
    }
  }

  const resetDialog = useEffectEvent(() => {
    workspace.load(null)
    clearSourceImage()
    setGridW(16)
    setGridH(16)
    setSelectedDestinationTilesetId('')
    setError(null)
  })

  useEffect(() => {
    if (!open) resetDialog()
  }, [open])

  const approvedTiles = useMemo(
    () => syntheticTiles.filter((tile) => approvedTileIds.includes(tile.id)),
    [syntheticTiles, approvedTileIds],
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
    sourceImage,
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

  const actions = useTileActions({ projectId, workspace, sourceImage, setError })
  const assignRegions = useAssignRegions({ projectId, draft: workspace, activeGroup, setError })
  const handleAssignSelectedToGroup = () => {
    assignRegions(syntheticTiles.filter((tile) => organizeSelectedTileIds.includes(tile.id)))
    setOrganizeSelectedTileIds([])
  }

  const handleSetActiveGroupId = (groupId: string | null) => {
    workspace.selectGroup(groupId)
    setOrganizeSelectedTileIds([])
  }

  return {
    workspace,
    actions,
    error,
    saveError: workspace.saveError,
    retrySave: workspace.retrySave,
    sourceImage,
    uploadingFileName,
    selectFile,
    selectedDestinationTilesetId,
    setSelectedDestinationTilesetId: handleSelectDestinationTileset,
    approvedTiles,
    gridW,
    gridH,
    organizeSelectedTileIds,
    handleSetActiveGroupId,
    handleCreateLocalGroup,
    handleAssignSelectedToGroup,
    ...sourceRegionTiles,
  }
}
