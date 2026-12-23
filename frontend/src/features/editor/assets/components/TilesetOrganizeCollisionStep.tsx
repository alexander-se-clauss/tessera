import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Snackbar, Typography } from '@mui/material'
import { useState } from 'react'
import type { ExtractedTile, TileType } from '../../model/types'
import type { GroupDraft, ObjectStateDraftDef, TileOverride, TilesetOrganizeCollisionStepProps } from './types'
import { EmptySourceCanvas } from './tileset-editor/EmptySourceCanvas'
import { LayoutTileContextMenu, type LayoutTileContextMenuState, type LayoutTileMenuMode } from './tileset-editor/LayoutTileContextMenu'
import { SourceRegionPanel } from './tileset-editor/SourceRegionPanel'
import { TileLayoutPreview } from './tileset-editor/TileLayoutPreview'
import { miniActionSx } from './tileset-editor/tilesetEditorStyles'
import { GroupPropertiesPanel } from './tileset-editor/GroupPropertiesPanel'
import { TileCollisionEditor } from './tileset-editor/TileCollisionEditor'

const TILE_SIZE = 16

export function TilesetOrganizeCollisionStep({
  allTiles,
  approvedTiles,
  sourceImageUrl,
  sourceImageWidth = 0,
  sourceImageHeight = 0,
  sourceGridW = TILE_SIZE,
  sourceGridH = TILE_SIZE,
  hasTargetTileset = true,
  sourceToolbarContent,
  targetSelector,
  crossTilesetTargets = [],
  onToggleSourceRegion,
  onCreateSourceRegionTile,
  activeGroup,
  groups,
  organizeSelectedTileIds,
  selectedLayoutTileId,
  draggedLayoutItem,
  onSetSelectedLayoutTileId,
  onSetDraggedLayoutItem,
  onDeleteGroup,
  onAssignSelectedToGroup,
  onUpdateGroupDimension,
  onUpdateGroupTileType,
  onUpdateGroupMeta,
  onUpdateTileOverride,
  onAppendAnimationFrame,
  onMoveLayoutItem,
  onRemoveTileFromGroup,
  onMoveTileToGroup,
  onMoveTileToTilesetGroup,
  onDuplicateTileToGroup,
  onRemoveTileFromSpecificGroup,
}: TilesetOrganizeCollisionStepProps) {
  const selectedTile = selectedLayoutTileId != null ? allTiles.find((tile) => tile.id === selectedLayoutTileId) ?? null : null
  const tileOverrides = ((activeGroup?.metadata.tileOverrides ?? {}) as Record<string, TileOverride>)
  const tileOverride = selectedLayoutTileId != null ? tileOverrides[String(selectedLayoutTileId)] ?? {} : {}
  const effectiveType = (tileOverride.tileType ?? activeGroup?.metadata.tileType ?? 'floor') as TileType
  const defaultCollision = String(activeGroup?.metadata.defaultCollision ?? ((activeGroup?.metadata.solid ?? false) ? 'solid' : 'none'))
  const effectiveSolid = (tileOverride.solid ?? (defaultCollision === 'solid')) as boolean
  const [animationFramePickerTileId, setAnimationFramePickerTileId] = useState<number | null>(null)
  const [stateSpritePickerIdx, setStateSpritePickerIdx] = useState<number | null>(null)
  const [layoutContextMenu, setLayoutContextMenu] = useState<LayoutTileContextMenuState>(null)
  const [layoutMenuMode, setLayoutMenuMode] = useState<LayoutTileMenuMode>('root')
  const [pendingLastTileRemoval, setPendingLastTileRemoval] = useState<{ tileId: number; group: GroupDraft } | null>(null)
  const [toastMessage, setToastMessage] = useState('')
  const [flashGroupId, setFlashGroupId] = useState<string | null>(null)
  const [fadingTileId, setFadingTileId] = useState<number | null>(null)

  const appendAnimationFrameTile = (frameTile: ExtractedTile) => {
    if (animationFramePickerTileId == null || !activeGroup) return
    onAppendAnimationFrame(animationFramePickerTileId, activeGroup.id, { tileId: frameTile.id, tileIndex: frameTile.index, x: 0, y: 0 })
  }

  const pickStateSpriteTile = (tile: ExtractedTile) => {
    if (stateSpritePickerIdx == null || !activeGroup) return
    const defs = (activeGroup.metadata.stateDefs ?? []) as ObjectStateDraftDef[]
    onUpdateGroupMeta(activeGroup.id, 'stateDefs', defs.map((s, i) => i === stateSpritePickerIdx ? { ...s, sprite: { ...s.sprite, tileIndex: tile.index, x: s.sprite.x ?? 0, y: s.sprite.y ?? 0 } } : s))
    setStateSpritePickerIdx(null)
  }

  const handleLayoutTileSelect = (tileId: number | null) => {
    onSetSelectedLayoutTileId(tileId)
  }

  const showToast = (message: string) => {
    setToastMessage(message)
  }

  const flashGroup = (groupId: string) => {
    setFlashGroupId(groupId)
    window.setTimeout(() => setFlashGroupId((current) => (current === groupId ? null : current)), 300)
  }

  const closeLayoutContextMenu = () => {
    setLayoutContextMenu(null)
    setLayoutMenuMode('root')
  }

  const handleMoveTileToGroup = (targetGroupId: string) => {
    if (!layoutContextMenu) return
    const targetGroup = groups.find((group) => group.id === targetGroupId)
    if (!targetGroup) return
    onMoveTileToGroup(layoutContextMenu.tileId, layoutContextMenu.groupId, targetGroupId)
    flashGroup(targetGroupId)
    showToast(`Moved to ${targetGroup.name}`)
    closeLayoutContextMenu()
  }

  const handleMoveTileToTilesetGroup = (targetTilesetId: number, targetGroupId: string) => {
    if (!layoutContextMenu || !onMoveTileToTilesetGroup) return
    const target = crossTilesetTargets
      .flatMap((tileset) => tileset.groups.map((group) => ({ tileset, group })))
      .find((candidate) => candidate.tileset.tilesetId === targetTilesetId && candidate.group.id === targetGroupId)
    if (!target) return
    onMoveTileToTilesetGroup(layoutContextMenu.tileId, layoutContextMenu.groupId, targetTilesetId, targetGroupId)
    showToast(`Moved to ${target.tileset.tilesetName} / ${target.group.name}`)
    closeLayoutContextMenu()
  }

  const handleDuplicateTileToGroup = (targetGroupId: string) => {
    if (!layoutContextMenu) return
    const targetGroup = groups.find((group) => group.id === targetGroupId)
    if (!targetGroup) return
    onDuplicateTileToGroup(layoutContextMenu.tileId, layoutContextMenu.groupId, targetGroupId)
    flashGroup(targetGroupId)
    showToast(`Duplicated to ${targetGroup.name}`)
    closeLayoutContextMenu()
  }

  const removeContextTile = (tileId: number, group: GroupDraft) => {
    setFadingTileId(tileId)
    window.setTimeout(() => {
      onRemoveTileFromSpecificGroup(tileId, group.id)
      setFadingTileId((current) => (current === tileId ? null : current))
      showToast(`Removed from ${group.name}`)
    }, 200)
  }

  const handleRemoveContextTile = () => {
    if (!layoutContextMenu) return
    const group = groups.find((candidate) => candidate.id === layoutContextMenu.groupId)
    if (!group) return
    if (group.tileRefs.length === 1) {
      setPendingLastTileRemoval({ tileId: layoutContextMenu.tileId, group })
      closeLayoutContextMenu()
      return
    }
    removeContextTile(layoutContextMenu.tileId, group)
    closeLayoutContextMenu()
  }

  const contextMenuGroup = layoutContextMenu ? groups.find((group) => group.id === layoutContextMenu.groupId) ?? null : null
  const contextMenuTile = layoutContextMenu ? allTiles.find((tile) => tile.id === layoutContextMenu.tileId) ?? null : null
  const contextMenuTargetGroups = contextMenuGroup ? groups.filter((group) => group.id !== contextMenuGroup.id) : []

  return (
    <>
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: {
          xs: 'minmax(0, 1fr)',
          lg: 'minmax(0, 1fr) minmax(0, 350px)',
        },
        gap: 0,
        flex: 1,
        minHeight: 0,
        height: '100%',
        overflow: 'hidden',
      }}
    >
      <Box
        sx={{
          minWidth: 0,
          minHeight: 0,
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          gap: 2,
          overflowY: 'hidden',
          overflowX: 'hidden',
          borderRight: '1px solid rgba(255,255,255,0.06)',
          p: 2,
        }}
      >
        {sourceImageUrl && onToggleSourceRegion ? (
          <SourceRegionPanel
            toolbarContent={sourceToolbarContent}
            imageUrl={sourceImageUrl}
            imageWidth={sourceImageWidth}
            imageHeight={sourceImageHeight}
            gridW={sourceGridW}
            gridH={sourceGridH}
            tiles={approvedTiles}
            selectedTileIds={organizeSelectedTileIds}
            isPickingAnimationFrame={animationFramePickerTileId != null || stateSpritePickerIdx != null}
            onToggleSourceRegion={onToggleSourceRegion}
            onPickAnimationFrameRegion={(region) => {
              const tile = onCreateSourceRegionTile?.(region)
              if (!tile) return
              if (stateSpritePickerIdx != null) { pickStateSpriteTile(tile); return }
              appendAnimationFrameTile(tile)
              setAnimationFramePickerTileId(null)
            }}
            onAssignSelected={onAssignSelectedToGroup}
            assignDisabled={!activeGroup || organizeSelectedTileIds.length === 0}
          />
        ) : (
          <EmptySourceCanvas toolbarContent={sourceToolbarContent} />
        )}

      </Box>

      <Box
        sx={{
          minWidth: 0,
          minHeight: 0,
          width: 'auto',
          maxWidth: '100%',
          height: '100%',
          maxHeight: '100%',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'stretch',
          gap: 3,
          overflowY: 'auto',
          overflowX: 'hidden',
          p: 2,
          '& > *': {
            minWidth: 0,
            maxWidth: '100%',
            width: '100%',
            flexShrink: 0,
          },
        }}
      >
        {!hasTargetTileset ? (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            Select a tileset to edit.
          </Typography>
        ) : (
          <>
            {targetSelector}
            <GroupPropertiesPanel
              activeGroup={activeGroup}
              onUpdateGroupDimension={onUpdateGroupDimension}
              onUpdateGroupTileType={onUpdateGroupTileType}
              onDeleteGroup={onDeleteGroup}
            />
            <TileLayoutPreview
              activeGroup={activeGroup}
              groups={groups}
              tiles={allTiles}
              selectedTileId={selectedLayoutTileId}
              draggedItem={draggedLayoutItem}
              tileOverrides={tileOverrides}
              sourceImageUrl={sourceImageUrl}
              tileWidth={sourceGridW}
              tileHeight={sourceGridH}
              highlightedTileId={layoutContextMenu?.tileId ?? null}
              fadingTileId={fadingTileId}
              flashActive={activeGroup?.id === flashGroupId}
              onSetSelectedTileId={handleLayoutTileSelect}
              onSetDraggedLayoutItem={onSetDraggedLayoutItem}
              onMoveLayoutItem={onMoveLayoutItem}
              onRemoveTile={onRemoveTileFromGroup}
              onOpenContextMenu={(tileId, event, mobile = false, groupId) => {
                const targetGroupId = groupId ?? activeGroup?.id
                if (!targetGroupId) return
                setLayoutContextMenu({
                  tileId,
                  groupId: targetGroupId,
                  x: mobile ? window.innerWidth / 2 : event.clientX,
                  y: mobile ? window.innerHeight / 2 : event.clientY,
                  mobile,
                })
                setLayoutMenuMode('root')
              }}
            />
            <TileCollisionEditor
              selectedTile={selectedTile}
              selectedTileId={selectedLayoutTileId}
              allTiles={allTiles}
              activeGroup={activeGroup}
              sourceImageUrl={sourceImageUrl}
              tileWidth={sourceGridW}
              tileHeight={sourceGridH}
              effectiveType={effectiveType}
              effectiveSolid={effectiveSolid}
              isPickingAnimationFrame={animationFramePickerTileId === selectedLayoutTileId}
              onStartAnimationFramePick={() => {
                if (selectedLayoutTileId != null) setAnimationFramePickerTileId(selectedLayoutTileId)
              }}
              onUpdateTileOverride={onUpdateTileOverride}
              onUpdateGroupMeta={onUpdateGroupMeta}
              stateSpritePickerIdx={stateSpritePickerIdx}
              onStartStateSpritePick={(idx) => setStateSpritePickerIdx(idx)}
            />
          </>
        )}
      </Box>
    </Box>
    <LayoutTileContextMenu
      open={layoutContextMenu != null && contextMenuGroup != null && contextMenuTile != null}
      state={layoutContextMenu}
      mode={layoutMenuMode}
      group={contextMenuGroup}
      targetGroups={contextMenuTargetGroups}
      crossTilesetTargets={crossTilesetTargets}
      onModeChange={setLayoutMenuMode}
      onClose={closeLayoutContextMenu}
      onMove={handleMoveTileToGroup}
      onMoveToTileset={handleMoveTileToTilesetGroup}
      onDuplicate={handleDuplicateTileToGroup}
      onRemove={handleRemoveContextTile}
    />
    <Dialog
      open={pendingLastTileRemoval != null}
      onClose={() => setPendingLastTileRemoval(null)}
      slotProps={{ paper: { sx: { bgcolor: '#1a1f26', color: '#d6dee8', border: '1px solid rgba(255,255,255,0.10)', borderRadius: 2 } } }}
    >
      <DialogTitle sx={{ fontSize: 16 }}>Remove last tile?</DialogTitle>
      <DialogContent sx={{ fontSize: 13, color: '#8f9baa' }}>
        This will empty the {pendingLastTileRemoval?.group.name} group. Continue?
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setPendingLastTileRemoval(null)} sx={miniActionSx}>Cancel</Button>
        <Button
          onClick={() => {
            if (pendingLastTileRemoval) removeContextTile(pendingLastTileRemoval.tileId, pendingLastTileRemoval.group)
            setPendingLastTileRemoval(null)
          }}
          sx={{ ...miniActionSx, color: '#E24B4A', borderColor: 'rgba(226,75,74,0.35)' }}
        >
          Remove
        </Button>
      </DialogActions>
    </Dialog>
    <Snackbar
      open={Boolean(toastMessage)}
      message={toastMessage}
      autoHideDuration={2000}
      onClose={() => setToastMessage('')}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      slotProps={{ content: { sx: { bgcolor: '#1a1f26', color: '#d6dee8', border: '1px solid rgba(255,255,255,0.10)' } } }}
    />
    </>
  )
}
