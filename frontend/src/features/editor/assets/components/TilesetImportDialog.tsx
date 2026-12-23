import { Alert, Box, ButtonBase, MenuItem, Select, Typography } from '@mui/material'
import { useEffect, useRef } from 'react'
import { AppDialog } from '../../components/AppDialog'
import { EditorToolbarSegment } from '../../components/EditorToolbar'
import { useAssignTileToTilesetGroupMutation } from '../../api/editorApi'
import { TargetSelector } from './TargetSelector'
import { TilesetOrganizeCollisionStep } from './TilesetOrganizeCollisionStep'
import { slotForTileIndex } from './tilesetImportUtils'
import type { TilesetImportDialogProps } from './types'
import { useTilesetImport } from './useTilesetImport'

export function TilesetImportDialog(props: TilesetImportDialogProps) {
  const {
    step,
    error,
    setError,
    loadDestination,
    handleUpload,
    file,
    setFile,
    imageUrl,
    imageSize,
    selectedDestinationTilesetId,
    setSelectedDestinationTilesetId,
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
    handleCommitAssignedTileSlot,
    handleToggleSourceRegion,
    handlePickStateSprite,
    handleCreateSourceRegionTile,
  } = useTilesetImport(props)
  const [assignTileToGroup] = useAssignTileToTilesetGroupMutation()
  const destinationTilesets = (props.availableTilesets ?? []).filter((tileset) => tileset.assetType === 'environment')

  useEffect(() => {
    if (!props.open || step !== 0 || !selectedDestinationTilesetId) return
    void handleUpload()
  }, [handleUpload, props.open, selectedDestinationTilesetId, step])

  const destinationVersion = useRef(0)
  useEffect(() => {
    destinationVersion.current++
  }, [props.open, selectedDestinationTilesetId])

  const handleAssignSelectedTiles = async () => {
    if (!imageUrl || !file || !organizeSelectedTileIds.length) return
    if (!activeGroup || !selectedDestinationTilesetId) {
      handleAssignSelectedToGroup()
      return
    }
    const selectedTileset = destinationTilesets.find((tileset) => tileset.id === selectedDestinationTilesetId)
    if (!selectedTileset) return
    const selectedTiles = allTiles.filter((tile) => organizeSelectedTileIds.includes(tile.id) && !String(tile.hash).startsWith('existing-'))
    const beforeSlots = new Set(
      (activeGroup.tileRefs ?? [])
        .map((ref) => allTiles.find((tile) => tile.id === ref.tileId))
        .filter((tile): tile is typeof allTiles[number] => Boolean(tile))
        .map((tile) => slotForTileIndex(tile.index, selectedTileset)),
    )
    const tileOverrides = (activeGroup.metadata.tileOverrides ?? {}) as Record<string, { blockedColors?: string[]; deletedPixels?: string[]; sourceOffsetX?: number; sourceOffsetY?: number }>
    setError(null)
    const version = destinationVersion.current
    let latest = selectedTileset
    let failures = 0
    handleAssignSelectedToGroup()
    for (const tile of selectedTiles) {
      const occurrence = tile.sourceOccurrences[0]
      if (!occurrence) {
        failures++
        continue
      }
      const override = tileOverrides[String(tile.id)] ?? {}
      try {
        const updatedTileset = await assignTileToGroup({
          projectId: props.projectId,
          tilesetId: Number(selectedDestinationTilesetId),
          groupId: activeGroup.id,
          sourceImage: file,
          tile: {
            clientId: String(tile.id),
            sourceX: occurrence.x + Number(override.sourceOffsetX ?? 0),
            sourceY: occurrence.y + Number(override.sourceOffsetY ?? 0),
            width: gridW,
            height: gridH,
            blockedColors: override.blockedColors ?? [],
            deletedPixels: override.deletedPixels ?? [],
            animated: false,
            frames: null,
          },
        }).unwrap()
        if (version !== destinationVersion.current) return
        latest = updatedTileset
        const targetGroup = updatedTileset.groups.find((group) => String(group.id) === String(activeGroup.id))
        const assignedSlot = (targetGroup?.tiles ?? []).find((slot) => !beforeSlots.has(slot))
        if (assignedSlot) {
          beforeSlots.add(assignedSlot)
          handleCommitAssignedTileSlot(tile.id, assignedSlot, updatedTileset)
        }
      } catch {
        if (version !== destinationVersion.current) return
        failures++
      }
    }
    if (failures) {
      // Each successful response includes all earlier successful assignments.
      loadDestination(latest, activeGroup.id)
      setError(selectedTiles.length === 1 ? 'Failed to assign the tile.' : `Failed to assign ${failures} of ${selectedTiles.length} tiles.`)
    }
  }

  return (
    <AppDialog
      open={props.open}
      onClose={props.onClose}
      title="Import tiles"
      height="min(900px, calc(100vh - 40px))"
      contentSx={{ p: '0 !important', pt: '0 !important', overflow: 'hidden' }}
    >
      {error && (
        <Box sx={{ px: 3, pt: 1.5, flexShrink: 0 }}>
          <Alert severity="error">{error}</Alert>
        </Box>
      )}
      <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <TilesetOrganizeCollisionStep
            allTiles={allTiles}
            approvedTiles={approvedTiles}
            sourceImageUrl={imageUrl || undefined}
            sourceImageWidth={imageSize.width}
            sourceImageHeight={imageSize.height}
            sourceGridW={gridW}
            sourceGridH={gridH}
            hasTargetTileset={selectedDestinationTilesetId !== ''}
            sourceToolbarContent={
              <ImportCanvasToolbar
                file={file}
                tilesets={destinationTilesets}
                selectedTilesetId={selectedDestinationTilesetId}
                onSelectTileset={setSelectedDestinationTilesetId}
                onSelectFile={setFile}
              />
            }
            targetSelector={
              <TargetSelector
                projectId={props.projectId}
                tilesets={destinationTilesets}
                selectedTilesetId={selectedDestinationTilesetId}
                selectedGroupId={activeGroup?.id ?? null}
                groups={groups}
                onSelectGroup={handleSetActiveGroupId}
                onLocalGroupCreated={handleCreateLocalGroup}
              />
            }
            crossTilesetTargets={destinationTilesets
              .filter((tileset) => tileset.assetType === 'environment' && tileset.id !== selectedDestinationTilesetId)
              .map((tileset) => ({
                tilesetId: tileset.id,
                tilesetName: tileset.name,
                groups: (tileset.groups ?? [])
                  .filter((group) => !group.system)
                  .map((group) => ({
                    id: String(group.id),
                    name: group.name,
                    width: Number(group.metadata?.width ?? 1),
                    height: Number(group.metadata?.height ?? 1),
                  })),
              }))
              .filter((target) => target.groups.length > 0)}
            onToggleSourceRegion={imageUrl ? handleToggleSourceRegion : undefined}
            onPickStateSprite={handlePickStateSprite}
            onCreateSourceRegionTile={imageUrl ? handleCreateSourceRegionTile : undefined}
            activeGroup={activeGroup}
            groups={groups}
            organizeSelectedTileIds={organizeSelectedTileIds}
            selectedLayoutTileId={selectedLayoutTileId}
            draggedLayoutItem={draggedLayoutItem}
            onSetSelectedLayoutTileId={setSelectedLayoutTileId}
            onSetDraggedLayoutItem={setDraggedLayoutItem}
            onDeleteGroup={handleDeleteGroup}
            onAssignSelectedToGroup={handleAssignSelectedTiles}
            onUpdateGroupDimension={handleUpdateGroupDimension}
            onUpdateGroupTileType={handleUpdateGroupTileType}
            onUpdateGroupMeta={handleUpdateGroupMeta}
            onUpdateTileOverride={handleUpdateTileOverride}
            onAppendAnimationFrame={handleAppendAnimationFrame}
            onMoveLayoutItem={handleMoveLayoutItem}
            onRemoveTileFromGroup={handleRemoveTileFromGroup}
            onMoveTileToGroup={handleMoveTileToGroup}
            onMoveTileToTilesetGroup={handleMoveTileToTilesetGroup}
            onDuplicateTileToGroup={handleDuplicateTileToGroup}
            onRemoveTileFromSpecificGroup={handleRemoveTileFromSpecificGroup}
          />
      </Box>
    </AppDialog>
  )
}

function ImportCanvasToolbar({
  file,
  tilesets,
  selectedTilesetId,
  onSelectTileset,
  onSelectFile,
}: {
  file: File | null
  tilesets: Array<{ id: number; name: string }>
  selectedTilesetId: number | ''
  onSelectTileset: (tilesetId: number | '') => void
  onSelectFile: (file: File | null) => void
}) {
  return (
    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
      <EditorToolbarSegment width={180} sx={{ px: 0, overflow: 'hidden' }}>
        <ButtonBase
          component="label"
          sx={{
            width: '100%',
            height: '100%',
            px: 1.5,
            justifyContent: 'flex-start',
            color: file ? '#d6dee8' : '#8f9baa',
          }}
        >
          <Typography noWrap component="span" sx={{ fontSize: 12, maxWidth: 150 }}>
            {file ? file.name : 'Choose PNG'}
          </Typography>
          <Box
            component="input"
            hidden
            type="file"
            accept=".png,image/png"
            onChange={(event) => onSelectFile(event.target.files?.[0] ?? null)}
          />
        </ButtonBase>
      </EditorToolbarSegment>
      <EditorToolbarSegment width={220} sx={{ px: 0 }}>
        <Select
          value={selectedTilesetId === '' ? '' : String(selectedTilesetId)}
          displayEmpty
          variant="standard"
          disableUnderline
          onChange={(event) => {
            const value = event.target.value
            onSelectTileset(value === '' ? '' : Number(value))
          }}
          sx={topBarSelectSx}
        >
          <MenuItem value="">Select tileset</MenuItem>
          {tilesets.map((tileset) => (
            <MenuItem key={tileset.id} value={String(tileset.id)}>{tileset.name}</MenuItem>
          ))}
        </Select>
      </EditorToolbarSegment>
    </Box>
  )
}

const topBarSelectSx = {
  width: '100%',
  height: '100%',
  color: '#8f9baa',
  fontSize: 12,
  '& .MuiSelect-select': {
    py: 0,
    px: 1.5,
    display: 'flex',
    alignItems: 'center',
  },
  '& .MuiSvgIcon-root': {
    fontSize: 16,
    color: '#8f9baa',
  },
}
