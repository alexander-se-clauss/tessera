import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import type { TileType } from '../../model/types'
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
  const { tiles: syntheticTiles, setTiles: setSyntheticTiles, activeGroup } = workspace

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

  const actions = useTileActions({ projectId, workspace, sourceFile: file, setError })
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
    file,
    setFile: selectFile,
    imageUrl,
    imageSize,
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
